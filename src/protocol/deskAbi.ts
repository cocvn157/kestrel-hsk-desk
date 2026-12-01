export const KESTREL_DESK_ABI = [
  {
    inputs: [
      {
        internalType: "address",
        name: "_authorizedAgent",
        type: "address"
      }
    ],
    stateMutability: "nonpayable",
    type: "constructor"
  },
  {
    inputs: [],
    name: "CircuitBreakerTripped",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint16",
        name: "got",
        type: "uint16"
      },
      {
        internalType: "uint16",
        name: "required",
        type: "uint16"
      }
    ],
    name: "ConfidenceBelowFloor",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "nextAllowedAt",
        type: "uint64"
      }
    ],
    name: "CooldownActive",
    type: "error"
  },
  {
    inputs: [],
    name: "DeskInactive",
    type: "error"
  },
  {
    inputs: [],
    name: "InsufficientBalance",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidRiskConfig",
    type: "error"
  },
  {
    inputs: [],
    name: "PoolNotInitialized",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "amountIn",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "maxAllowed",
        type: "uint256"
      }
    ],
    name: "PositionCapExceeded",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "impactBps",
        type: "uint256"
      },
      {
        internalType: "uint16",
        name: "maxImpactBps",
        type: "uint16"
      }
    ],
    name: "PriceImpactTooHigh",
    type: "error"
  },
  {
    inputs: [],
    name: "ReentrancyLocked",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "amountOut",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "minAmountOut",
        type: "uint256"
      }
    ],
    name: "SlippageExceeded",
    type: "error"
  },
  {
    inputs: [],
    name: "TradeExpired",
    type: "error"
  },
  {
    inputs: [],
    name: "TradeNotFound",
    type: "error"
  },
  {
    inputs: [],
    name: "TransferFailed",
    type: "error"
  },
  {
    inputs: [],
    name: "UnauthorizedAgent",
    type: "error"
  },
  {
    inputs: [],
    name: "UnauthorizedOwner",
    type: "error"
  },
  {
    inputs: [],
    name: "ZeroAddress",
    type: "error"
  },
  {
    inputs: [],
    name: "ZeroAmount",
    type: "error"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "previousAgent",
        type: "address"
      },
      {
        indexed: true,
        internalType: "address",
        name: "newAgent",
        type: "address"
      }
    ],
    name: "AuthorizedAgentUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "recipient",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "baseWithdrawnWei",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "remainingAgentBaseWei",
        type: "uint256"
      }
    ],
    name: "CapitalWithdrawn",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "newPeakPortfolioValueE6",
        type: "uint256"
      }
    ],
    name: "CircuitBreakerReset",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "tradeId",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "portfolioValueE6",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "peakPortfolioValueE6",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "drawdownBps",
        type: "uint256"
      }
    ],
    name: "CircuitBreakerTriggered",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "sender",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "baseAddedWei",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "quoteAddedE6",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "spotPriceE6",
        type: "uint256"
      }
    ],
    name: "LiquidityDeposited",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint16",
        name: "maxSlippageBps",
        type: "uint16"
      },
      {
        indexed: false,
        internalType: "uint16",
        name: "maxPriceImpactBps",
        type: "uint16"
      },
      {
        indexed: false,
        internalType: "uint16",
        name: "minConfidenceBps",
        type: "uint16"
      },
      {
        indexed: false,
        internalType: "uint16",
        name: "maxDrawdownBps",
        type: "uint16"
      },
      {
        indexed: false,
        internalType: "uint16",
        name: "maxTradeShareBps",
        type: "uint16"
      },
      {
        indexed: false,
        internalType: "uint32",
        name: "cooldownSeconds",
        type: "uint32"
      },
      {
        indexed: false,
        internalType: "bool",
        name: "active",
        type: "bool"
      }
    ],
    name: "RiskConfigUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "tradeId",
        type: "uint256"
      },
      {
        indexed: true,
        internalType: "bytes32",
        name: "strategyId",
        type: "bytes32"
      },
      {
        indexed: true,
        internalType: "bytes32",
        name: "signalHash",
        type: "bytes32"
      },
      {
        indexed: false,
        internalType: "bool",
        name: "buyBase",
        type: "bool"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "amountIn",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "amountOut",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "executionPriceE6",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "spotPriceAfterE6",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "impactBps",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint16",
        name: "confidenceBps",
        type: "uint16"
      }
    ],
    name: "TradeExecuted",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "sender",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "baseAddedWei",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "totalAgentBaseWei",
        type: "uint256"
      }
    ],
    name: "TradingCapitalDeposited",
    type: "event"
  },
  {
    inputs: [],
    name: "BASE_UNIT",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "BPS_DENOMINATOR",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "DEFAULT_INITIAL_PRICE_E6",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "FEE_BPS",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "agentBaseBalanceWei",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "agentQuoteBalanceE6",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "authorizedAgent",
    outputs: [
      {
        internalType: "address",
        name: "",
        type: "address"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "circuitBreakerTripped",
    outputs: [
      {
        internalType: "bool",
        name: "",
        type: "bool"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "cumulativePrice",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "depositLiquidity",
    outputs: [],
    stateMutability: "payable",
    type: "function"
  },
  {
    inputs: [],
    name: "depositTradingCapital",
    outputs: [],
    stateMutability: "payable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "bytes32",
        name: "strategyId",
        type: "bytes32"
      },
      {
        internalType: "bool",
        name: "buyBase",
        type: "bool"
      },
      {
        internalType: "uint256",
        name: "amountIn",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "minAmountOut",
        type: "uint256"
      },
      {
        internalType: "uint16",
        name: "confidenceBps",
        type: "uint16"
      },
      {
        internalType: "bytes32",
        name: "signalHash",
        type: "bytes32"
      },
      {
        internalType: "uint64",
        name: "deadline",
        type: "uint64"
      }
    ],
    name: "executeAgentTrade",
    outputs: [
      {
        internalType: "uint256",
        name: "tradeId",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "amountOut",
        type: "uint256"
      }
    ],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "tradeId",
        type: "uint256"
      }
    ],
    name: "getTrade",
    outputs: [
      {
        components: [
          {
            internalType: "uint256",
            name: "tradeId",
            type: "uint256"
          },
          {
            internalType: "bytes32",
            name: "strategyId",
            type: "bytes32"
          },
          {
            internalType: "bytes32",
            name: "signalHash",
            type: "bytes32"
          },
          {
            internalType: "bool",
            name: "buyBase",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "amountIn",
            type: "uint256"
          },
          {
            internalType: "uint256",
            name: "amountOut",
            type: "uint256"
          },
          {
            internalType: "uint256",
            name: "executionPriceE6",
            type: "uint256"
          },
          {
            internalType: "uint256",
            name: "spotPriceAfterE6",
            type: "uint256"
          },
          {
            internalType: "uint256",
            name: "impactBps",
            type: "uint256"
          },
          {
            internalType: "uint16",
            name: "confidenceBps",
            type: "uint16"
          },
          {
            internalType: "uint64",
            name: "timestamp",
            type: "uint64"
          },
          {
            internalType: "address",
            name: "executor",
            type: "address"
          }
        ],
        internalType: "struct KestrelTradingDesk.TradeRecord",
        name: "",
        type: "tuple"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getVaultMetrics",
    outputs: [
      {
        internalType: "uint256",
        name: "_reserveBaseWei",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "_reserveQuoteE6",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "_agentBaseBalanceWei",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "_agentQuoteBalanceE6",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "_spotPriceE6",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "_portfolioValueE6",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "_peakPortfolioValueE6",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "_cumulativePrice",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "_totalTrades",
        type: "uint256"
      },
      {
        internalType: "bool",
        name: "_circuitBreakerTripped",
        type: "bool"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "lastTradeTimestamp",
    outputs: [
      {
        internalType: "uint64",
        name: "",
        type: "uint64"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "lastUpdateTimestamp",
    outputs: [
      {
        internalType: "uint64",
        name: "",
        type: "uint64"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "owner",
    outputs: [
      {
        internalType: "address",
        name: "",
        type: "address"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "peakPortfolioValueE6",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "portfolioValueE6",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "bool",
        name: "buyBase",
        type: "bool"
      },
      {
        internalType: "uint256",
        name: "amountIn",
        type: "uint256"
      }
    ],
    name: "quoteSwap",
    outputs: [
      {
        internalType: "uint256",
        name: "amountOut",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "impactBps",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "postSpotPriceE6",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "reserveBaseWei",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "reserveQuoteE6",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "resetCircuitBreaker",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "riskConfig",
    outputs: [
      {
        internalType: "uint16",
        name: "maxSlippageBps",
        type: "uint16"
      },
      {
        internalType: "uint16",
        name: "maxPriceImpactBps",
        type: "uint16"
      },
      {
        internalType: "uint16",
        name: "minConfidenceBps",
        type: "uint16"
      },
      {
        internalType: "uint16",
        name: "maxDrawdownBps",
        type: "uint16"
      },
      {
        internalType: "uint16",
        name: "maxTradeShareBps",
        type: "uint16"
      },
      {
        internalType: "uint32",
        name: "cooldownSeconds",
        type: "uint32"
      },
      {
        internalType: "bool",
        name: "active",
        type: "bool"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "newAgent",
        type: "address"
      }
    ],
    name: "setAuthorizedAgent",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        components: [
          {
            internalType: "uint16",
            name: "maxSlippageBps",
            type: "uint16"
          },
          {
            internalType: "uint16",
            name: "maxPriceImpactBps",
            type: "uint16"
          },
          {
            internalType: "uint16",
            name: "minConfidenceBps",
            type: "uint16"
          },
          {
            internalType: "uint16",
            name: "maxDrawdownBps",
            type: "uint16"
          },
          {
            internalType: "uint16",
            name: "maxTradeShareBps",
            type: "uint16"
          },
          {
            internalType: "uint32",
            name: "cooldownSeconds",
            type: "uint32"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          }
        ],
        internalType: "struct KestrelTradingDesk.RiskConfig",
        name: "newConfig",
        type: "tuple"
      }
    ],
    name: "setRiskConfig",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "spotPriceE6",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "totalTrades",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    name: "trades",
    outputs: [
      {
        internalType: "uint256",
        name: "tradeId",
        type: "uint256"
      },
      {
        internalType: "bytes32",
        name: "strategyId",
        type: "bytes32"
      },
      {
        internalType: "bytes32",
        name: "signalHash",
        type: "bytes32"
      },
      {
        internalType: "bool",
        name: "buyBase",
        type: "bool"
      },
      {
        internalType: "uint256",
        name: "amountIn",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "amountOut",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "executionPriceE6",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "spotPriceAfterE6",
        type: "uint256"
      },
      {
        internalType: "uint256",
        name: "impactBps",
        type: "uint256"
      },
      {
        internalType: "uint16",
        name: "confidenceBps",
        type: "uint16"
      },
      {
        internalType: "uint64",
        name: "timestamp",
        type: "uint64"
      },
      {
        internalType: "address",
        name: "executor",
        type: "address"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address payable",
        name: "recipient",
        type: "address"
      },
      {
        internalType: "uint256",
        name: "baseAmountWei",
        type: "uint256"
      }
    ],
    name: "withdrawCapital",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  }
] as const;

export type KestrelDeskAbi = typeof KESTREL_DESK_ABI;
