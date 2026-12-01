// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title KestrelTradingDesk
 * @notice Autonomous risk-bounded AI trading desk with a built-in constant-product
 *         HSK / USDC.hsk AMM, cumulative TWAP oracle, on-chain confidence &
 *         position-cap enforcement, and automatic drawdown circuit breaker.
 */
contract KestrelTradingDesk {
    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant FEE_BPS = 30;
    uint256 public constant BASE_UNIT = 1e18;
    uint256 public constant DEFAULT_INITIAL_PRICE_E6 = 1_000_000; // 1.000000 USDC.hsk per HSK

    struct RiskConfig {
        uint16 maxSlippageBps;
        uint16 maxPriceImpactBps;
        uint16 minConfidenceBps;
        uint16 maxDrawdownBps;
        uint16 maxTradeShareBps;
        uint32 cooldownSeconds;
        bool active;
    }

    struct TradeRecord {
        uint256 tradeId;
        bytes32 strategyId;
        bytes32 signalHash;
        bool buyBase;
        uint256 amountIn;
        uint256 amountOut;
        uint256 executionPriceE6;
        uint256 spotPriceAfterE6;
        uint256 impactBps;
        uint16 confidenceBps;
        uint64 timestamp;
        address executor;
    }

    address public owner;
    address public authorizedAgent;

    uint256 public reserveBaseWei;
    uint256 public reserveQuoteE6;
    uint256 public agentBaseBalanceWei;
    uint256 public agentQuoteBalanceE6;

    uint256 public cumulativePrice;
    uint64 public lastUpdateTimestamp;
    uint64 public lastTradeTimestamp;

    uint256 public peakPortfolioValueE6;
    bool public circuitBreakerTripped;

    RiskConfig public riskConfig;
    TradeRecord[] public trades;

    uint256 private _unlocked = 1;

    error UnauthorizedOwner();
    error UnauthorizedAgent();
    error ZeroAddress();
    error ZeroAmount();
    error PoolNotInitialized();
    error DeskInactive();
    error InvalidRiskConfig();
    error InsufficientBalance();
    error TransferFailed();
    error CircuitBreakerTripped();
    error TradeExpired();
    error ConfidenceBelowFloor(uint16 got, uint16 required);
    error CooldownActive(uint64 nextAllowedAt);
    error PositionCapExceeded(uint256 amountIn, uint256 maxAllowed);
    error PriceImpactTooHigh(uint256 impactBps, uint16 maxImpactBps);
    error SlippageExceeded(uint256 amountOut, uint256 minAmountOut);
    error TradeNotFound();
    error ReentrancyLocked();

    event LiquidityDeposited(
        address indexed sender,
        uint256 baseAddedWei,
        uint256 quoteAddedE6,
        uint256 spotPriceE6
    );
    event TradingCapitalDeposited(
        address indexed sender,
        uint256 baseAddedWei,
        uint256 totalAgentBaseWei
    );
    event CapitalWithdrawn(
        address indexed recipient,
        uint256 baseWithdrawnWei,
        uint256 remainingAgentBaseWei
    );
    event AuthorizedAgentUpdated(address indexed previousAgent, address indexed newAgent);
    event RiskConfigUpdated(
        uint16 maxSlippageBps,
        uint16 maxPriceImpactBps,
        uint16 minConfidenceBps,
        uint16 maxDrawdownBps,
        uint16 maxTradeShareBps,
        uint32 cooldownSeconds,
        bool active
    );
    event TradeExecuted(
        uint256 indexed tradeId,
        bytes32 indexed strategyId,
        bytes32 indexed signalHash,
        bool buyBase,
        uint256 amountIn,
        uint256 amountOut,
        uint256 executionPriceE6,
        uint256 spotPriceAfterE6,
        uint256 impactBps,
        uint16 confidenceBps
    );
    event CircuitBreakerTriggered(
        uint256 indexed tradeId,
        uint256 portfolioValueE6,
        uint256 peakPortfolioValueE6,
        uint256 drawdownBps
    );
    event CircuitBreakerReset(address indexed owner, uint256 newPeakPortfolioValueE6);

    modifier onlyOwner() {
        if (msg.sender != owner) revert UnauthorizedOwner();
        _;
    }

    modifier nonReentrant() {
        if (_unlocked != 1) revert ReentrancyLocked();
        _unlocked = 2;
        _;
        _unlocked = 1;
    }

    constructor(address _authorizedAgent) {
        owner = msg.sender;
        authorizedAgent = _authorizedAgent == address(0) ? msg.sender : _authorizedAgent;
        riskConfig = RiskConfig({
            maxSlippageBps: 300,
            maxPriceImpactBps: 500,
            minConfidenceBps: 7000,
            maxDrawdownBps: 1000,
            maxTradeShareBps: 2500,
            cooldownSeconds: 0,
            active: true
        });
        lastUpdateTimestamp = uint64(block.timestamp);
        emit AuthorizedAgentUpdated(address(0), authorizedAgent);
    }

    function depositLiquidity() external payable onlyOwner nonReentrant {
        if (msg.value == 0) revert ZeroAmount();
        _updateTwap();

        uint256 quoteAdded;
        if (reserveBaseWei == 0) {
            quoteAdded = (msg.value * DEFAULT_INITIAL_PRICE_E6) / BASE_UNIT;
            if (quoteAdded == 0) revert ZeroAmount();
            reserveBaseWei = msg.value;
            reserveQuoteE6 = quoteAdded;
        } else {
            quoteAdded = (msg.value * reserveQuoteE6) / reserveBaseWei;
            if (quoteAdded == 0) revert ZeroAmount();
            reserveBaseWei += msg.value;
            reserveQuoteE6 += quoteAdded;
        }

        emit LiquidityDeposited(msg.sender, msg.value, quoteAdded, spotPriceE6());
    }

    function depositTradingCapital() external payable onlyOwner nonReentrant {
        if (msg.value == 0) revert ZeroAmount();
        agentBaseBalanceWei += msg.value;

        uint256 currentVal = portfolioValueE6();
        if (currentVal > peakPortfolioValueE6) {
            peakPortfolioValueE6 = currentVal;
        }

        emit TradingCapitalDeposited(msg.sender, msg.value, agentBaseBalanceWei);
    }

    function setAuthorizedAgent(address newAgent) external onlyOwner {
        if (newAgent == address(0)) revert ZeroAddress();
        address previous = authorizedAgent;
        authorizedAgent = newAgent;
        emit AuthorizedAgentUpdated(previous, newAgent);
    }

    function setRiskConfig(RiskConfig calldata newConfig) external onlyOwner {
        if (
            newConfig.maxSlippageBps > BPS_DENOMINATOR ||
            newConfig.maxPriceImpactBps > BPS_DENOMINATOR ||
            newConfig.minConfidenceBps > BPS_DENOMINATOR ||
            newConfig.maxDrawdownBps > BPS_DENOMINATOR ||
            newConfig.maxTradeShareBps == 0 ||
            newConfig.maxTradeShareBps > BPS_DENOMINATOR
        ) {
            revert InvalidRiskConfig();
        }

        riskConfig = newConfig;
        emit RiskConfigUpdated(
            newConfig.maxSlippageBps,
            newConfig.maxPriceImpactBps,
            newConfig.minConfidenceBps,
            newConfig.maxDrawdownBps,
            newConfig.maxTradeShareBps,
            newConfig.cooldownSeconds,
            newConfig.active
        );
    }

    function withdrawCapital(address payable recipient, uint256 baseAmountWei)
        external
        onlyOwner
        nonReentrant
    {
        if (recipient == address(0)) revert ZeroAddress();
        if (baseAmountWei == 0) revert ZeroAmount();
        if (baseAmountWei > agentBaseBalanceWei) revert InsufficientBalance();

        agentBaseBalanceWei -= baseAmountWei;
        peakPortfolioValueE6 = portfolioValueE6();

        (bool ok, ) = recipient.call{value: baseAmountWei}("");
        if (!ok) revert TransferFailed();

        emit CapitalWithdrawn(recipient, baseAmountWei, agentBaseBalanceWei);
    }

    function resetCircuitBreaker() external onlyOwner {
        circuitBreakerTripped = false;
        peakPortfolioValueE6 = portfolioValueE6();
        emit CircuitBreakerReset(msg.sender, peakPortfolioValueE6);
    }

    function spotPriceE6() public view returns (uint256) {
        if (reserveBaseWei == 0) return 0;
        return (reserveQuoteE6 * BASE_UNIT) / reserveBaseWei;
    }

    function portfolioValueE6() public view returns (uint256) {
        return ((agentBaseBalanceWei * spotPriceE6()) / BASE_UNIT) + agentQuoteBalanceE6;
    }

    function quoteSwap(bool buyBase, uint256 amountIn)
        public
        view
        returns (uint256 amountOut, uint256 impactBps, uint256 postSpotPriceE6)
    {
        if (amountIn == 0 || reserveBaseWei == 0 || reserveQuoteE6 == 0) {
            return (0, 0, spotPriceE6());
        }

        uint256 amountInWithFee = amountIn * (BPS_DENOMINATOR - FEE_BPS);

        if (buyBase) {
            amountOut = (amountInWithFee * reserveBaseWei) /
                (reserveQuoteE6 * BPS_DENOMINATOR + amountInWithFee);
            impactBps = (amountIn * BPS_DENOMINATOR) / (reserveQuoteE6 + amountIn);
            uint256 newQuote = reserveQuoteE6 + amountIn;
            uint256 newBase = reserveBaseWei - amountOut;
            postSpotPriceE6 = newBase > 0 ? (newQuote * BASE_UNIT) / newBase : 0;
        } else {
            amountOut = (amountInWithFee * reserveQuoteE6) /
                (reserveBaseWei * BPS_DENOMINATOR + amountInWithFee);
            impactBps = (amountIn * BPS_DENOMINATOR) / (reserveBaseWei + amountIn);
            uint256 newBase = reserveBaseWei + amountIn;
            uint256 newQuote = reserveQuoteE6 - amountOut;
            postSpotPriceE6 = (newQuote * BASE_UNIT) / newBase;
        }
    }

    function executeAgentTrade(
        bytes32 strategyId,
        bool buyBase,
        uint256 amountIn,
        uint256 minAmountOut,
        uint16 confidenceBps,
        bytes32 signalHash,
        uint64 deadline
    ) external nonReentrant returns (uint256 tradeId, uint256 amountOut) {
        _validateTradePreconditions(buyBase, amountIn, confidenceBps, deadline);
        _updateTwap();

        uint256 impactBps;
        uint256 postSpotPriceE6;
        (amountOut, impactBps, postSpotPriceE6) = quoteSwap(buyBase, amountIn);

        if (impactBps > riskConfig.maxPriceImpactBps) {
            revert PriceImpactTooHigh(impactBps, riskConfig.maxPriceImpactBps);
        }

        _enforceSlippage(buyBase, amountIn, amountOut, minAmountOut);

        TradeRecord memory rec;
        rec.tradeId = trades.length;
        rec.strategyId = strategyId;
        rec.signalHash = signalHash;
        rec.buyBase = buyBase;
        rec.amountIn = amountIn;
        rec.amountOut = amountOut;
        rec.executionPriceE6 = _applySwapBalances(buyBase, amountIn, amountOut);
        rec.spotPriceAfterE6 = postSpotPriceE6;
        rec.impactBps = impactBps;
        rec.confidenceBps = confidenceBps;
        rec.timestamp = uint64(block.timestamp);
        rec.executor = msg.sender;

        lastTradeTimestamp = rec.timestamp;
        tradeId = rec.tradeId;
        _recordTrade(rec);

        _checkDrawdown(tradeId);
    }

    function _recordTrade(TradeRecord memory rec) internal {
        trades.push(rec);

        emit TradeExecuted(
            rec.tradeId,
            rec.strategyId,
            rec.signalHash,
            rec.buyBase,
            rec.amountIn,
            rec.amountOut,
            rec.executionPriceE6,
            rec.spotPriceAfterE6,
            rec.impactBps,
            rec.confidenceBps
        );
    }

    function _validateTradePreconditions(
        bool buyBase,
        uint256 amountIn,
        uint16 confidenceBps,
        uint64 deadline
    ) internal view {
        if (msg.sender != authorizedAgent && msg.sender != owner) revert UnauthorizedAgent();
        if (circuitBreakerTripped) revert CircuitBreakerTripped();
        if (!riskConfig.active) revert DeskInactive();
        if (reserveBaseWei == 0 || reserveQuoteE6 == 0) revert PoolNotInitialized();
        if (block.timestamp > deadline) revert TradeExpired();
        if (amountIn == 0) revert ZeroAmount();

        if (confidenceBps < riskConfig.minConfidenceBps) {
            revert ConfidenceBelowFloor(confidenceBps, riskConfig.minConfidenceBps);
        }

        if (riskConfig.cooldownSeconds > 0 && lastTradeTimestamp != 0) {
            uint64 nextAllowedAt = lastTradeTimestamp + uint64(riskConfig.cooldownSeconds);
            if (block.timestamp < nextAllowedAt) {
                revert CooldownActive(nextAllowedAt);
            }
        }

        uint256 availableBalance = buyBase ? agentQuoteBalanceE6 : agentBaseBalanceWei;
        uint256 maxAllowed = (availableBalance * riskConfig.maxTradeShareBps) / BPS_DENOMINATOR;
        if (amountIn > maxAllowed) {
            revert PositionCapExceeded(amountIn, maxAllowed);
        }
    }

    function _enforceSlippage(
        bool buyBase,
        uint256 amountIn,
        uint256 amountOut,
        uint256 minAmountOut
    ) internal view {
        uint256 spotOut = buyBase
            ? (amountIn * reserveBaseWei) / reserveQuoteE6
            : (amountIn * reserveQuoteE6) / reserveBaseWei;
        uint256 minAllowedBySlippage = (spotOut * (BPS_DENOMINATOR - riskConfig.maxSlippageBps)) /
            BPS_DENOMINATOR;
        uint256 effectiveMinOut = minAmountOut > minAllowedBySlippage
            ? minAmountOut
            : minAllowedBySlippage;

        if (amountOut == 0 || amountOut < effectiveMinOut) {
            revert SlippageExceeded(amountOut, effectiveMinOut);
        }
    }

    function _applySwapBalances(
        bool buyBase,
        uint256 amountIn,
        uint256 amountOut
    ) internal returns (uint256 executionPriceE6) {
        if (buyBase) {
            reserveQuoteE6 += amountIn;
            reserveBaseWei -= amountOut;
            agentQuoteBalanceE6 -= amountIn;
            agentBaseBalanceWei += amountOut;
            return (amountIn * BASE_UNIT) / amountOut;
        } else {
            reserveBaseWei += amountIn;
            reserveQuoteE6 -= amountOut;
            agentBaseBalanceWei -= amountIn;
            agentQuoteBalanceE6 += amountOut;
            return (amountOut * BASE_UNIT) / amountIn;
        }
    }

    function _checkDrawdown(uint256 tradeId) internal {
        uint256 currentVal = portfolioValueE6();
        if (currentVal > peakPortfolioValueE6) {
            peakPortfolioValueE6 = currentVal;
        } else if (peakPortfolioValueE6 > 0) {
            uint256 drawdownBps = ((peakPortfolioValueE6 - currentVal) * BPS_DENOMINATOR) /
                peakPortfolioValueE6;
            if (drawdownBps >= riskConfig.maxDrawdownBps) {
                circuitBreakerTripped = true;
                emit CircuitBreakerTriggered(tradeId, currentVal, peakPortfolioValueE6, drawdownBps);
            }
        }
    }

    function totalTrades() external view returns (uint256) {
        return trades.length;
    }

    function getTrade(uint256 tradeId) external view returns (TradeRecord memory) {
        if (tradeId >= trades.length) revert TradeNotFound();
        return trades[tradeId];
    }

    function getVaultMetrics()
        external
        view
        returns (
            uint256 _reserveBaseWei,
            uint256 _reserveQuoteE6,
            uint256 _agentBaseBalanceWei,
            uint256 _agentQuoteBalanceE6,
            uint256 _spotPriceE6,
            uint256 _portfolioValueE6,
            uint256 _peakPortfolioValueE6,
            uint256 _cumulativePrice,
            uint256 _totalTrades,
            bool _circuitBreakerTripped
        )
    {
        return (
            reserveBaseWei,
            reserveQuoteE6,
            agentBaseBalanceWei,
            agentQuoteBalanceE6,
            spotPriceE6(),
            portfolioValueE6(),
            peakPortfolioValueE6,
            cumulativePrice,
            trades.length,
            circuitBreakerTripped
        );
    }

    function _updateTwap() internal {
        uint64 nowTs = uint64(block.timestamp);
        if (lastUpdateTimestamp != 0 && nowTs > lastUpdateTimestamp && reserveBaseWei > 0) {
            uint256 elapsed = uint256(nowTs - lastUpdateTimestamp);
            cumulativePrice += spotPriceE6() * elapsed;
        }
        lastUpdateTimestamp = nowTs;
    }
}
