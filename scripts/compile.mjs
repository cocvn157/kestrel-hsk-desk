import fs from "node:fs";
import path from "node:path";
import solc from "solc";

const rootDir = process.cwd();
const contractPath = path.join(rootDir, "contracts", "KestrelTradingDesk.sol");
const artifactDir = path.join(rootDir, "artifacts");
const artifactPath = path.join(artifactDir, "KestrelTradingDesk.json");

export function compileTradingDeskContract() {
  const source = fs.readFileSync(contractPath, "utf8");
  const standardJsonInput = {
    language: "Solidity",
    sources: {
      "KestrelTradingDesk.sol": {
        content: source
      }
    },
    settings: {
      optimizer: {
        enabled: true,
        runs: 200
      },
      outputSelection: {
        "*": {
          "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object", "metadata"]
        }
      }
    }
  };

  const output = JSON.parse(solc.compile(JSON.stringify(standardJsonInput)));
  const errors = output.errors || [];
  const fatalErrors = errors.filter((e) => e.severity === "error");
  const warnings = errors.filter((e) => e.severity !== "error");

  for (const w of warnings) {
    console.warn(`[solc warning] ${w.formattedMessage}`);
  }

  if (fatalErrors.length > 0) {
    for (const err of fatalErrors) {
      console.error(`[solc error] ${err.formattedMessage}`);
    }
    throw new Error(`Solidity compilation failed with ${fatalErrors.length} error(s).`);
  }

  const compiled = output.contracts["KestrelTradingDesk.sol"].KestrelTradingDesk;
  if (!compiled) {
    throw new Error("KestrelTradingDesk contract output missing from solc.");
  }

  const bytecode = `0x${compiled.evm.bytecode.object}`;
  const deployedBytecode = `0x${compiled.evm.deployedBytecode.object}`;
  const artifact = {
    contractName: "KestrelTradingDesk",
    compilerVersion: solc.version(),
    abi: compiled.abi,
    bytecode,
    deployedBytecode,
    bytecodeBytes: compiled.evm.bytecode.object.length / 2,
    standardJsonInput
  };

  fs.mkdirSync(artifactDir, { recursive: true });
  fs.writeFileSync(artifactPath, JSON.stringify(artifact, null, 2));

  return artifact;
}

const isCli =
  import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}` ||
  process.argv[1]?.endsWith("compile.mjs");

if (isCli) {
  const artifact = compileTradingDeskContract();
  console.log(
    `Compiled ${artifact.contractName} (solc ${artifact.compilerVersion}) -> ${artifact.bytecodeBytes} bytes -> ${path.relative(rootDir, artifactPath)}`
  );
}
