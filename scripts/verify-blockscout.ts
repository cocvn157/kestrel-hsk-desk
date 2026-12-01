import fs from "node:fs";
import path from "node:path";

interface DeploymentFile {
  explorerUrl: string;
  contractAddress: string;
  contractName: string;
  compilerVersion: string;
  constructorArgsEncoded?: string;
  verifiedOnBlockscout?: boolean;
}

interface ArtifactFile {
  compilerVersion: string;
  standardJsonInput: Record<string, unknown>;
}

function toBlockscoutCompilerVersion(solcVersion: string): string {
  // e.g. "0.8.39+commit.ce47f2c8.Emscripten.clang" -> "v0.8.39+commit.ce47f2c8"
  const match = solcVersion.match(/^(\d+\.\d+\.\d+\+commit\.[a-f0-9]+)/i);
  if (!match) {
    throw new Error(`Unexpected solc version format: ${solcVersion}`);
  }
  return `v${match[1]}`;
}

async function checkStatus(baseApi: string): Promise<{ is_verified: boolean; name?: string }> {
  const res = await fetch(baseApi);
  if (!res.ok) {
    throw new Error(`GET ${baseApi} returned ${res.status}`);
  }
  const data = (await res.json()) as { is_verified?: boolean; name?: string };
  return { is_verified: Boolean(data.is_verified), name: data.name };
}

async function main(): Promise<void> {
  const rootDir = process.cwd();
  const deploymentPath = path.join(rootDir, "src", "protocol", "deployment.json");
  const artifactPath = path.join(rootDir, "artifacts", "KestrelTradingDesk.json");
  const contractPath = path.join(rootDir, "contracts", "KestrelTradingDesk.sol");

  const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8")) as DeploymentFile;
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8")) as ArtifactFile;
  const sourceCode = fs.readFileSync(contractPath, "utf8");

  const baseExplorer = deployment.explorerUrl.replace(/\/$/, "");
  const smartContractUrl = `${baseExplorer}/api/v2/smart-contracts/${deployment.contractAddress}`;
  const compilerVersion = toBlockscoutCompilerVersion(artifact.compilerVersion);

  const initial = await checkStatus(smartContractUrl);
  if (initial.is_verified) {
    console.log(`Already verified on Blockscout: ${deployment.contractAddress}`);
    deployment.verifiedOnBlockscout = true;
    fs.writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2));
    return;
  }

  console.log(`Submitting Blockscout verification for ${deployment.contractAddress} (${compilerVersion})...`);

  // Try standard-input multipart upload first (official Blockscout v2 API)
  const form = new FormData();
  form.append("compiler_version", compilerVersion);
  form.append("license_type", "mit");
  if (deployment.constructorArgsEncoded) {
    const rawArgs = deployment.constructorArgsEncoded.replace(/^0x/, "");
    if (rawArgs.length > 0) {
      form.append("constructor_args", rawArgs);
    }
  }
  const stdBlob = new Blob([JSON.stringify(artifact.standardJsonInput)], { type: "application/json" });
  form.append("files[0]", stdBlob, "standard-input.json");

  const stdUrl = `${smartContractUrl}/verification/via/standard-input`;
  const stdRes = await fetch(stdUrl, { method: "POST", body: form });
  const stdText = await stdRes.text();
  console.log(`standard-input response (${stdRes.status}): ${stdText}`);

  if (!stdRes.ok) {
    // Fallback to flattened-code JSON endpoint
    const flatUrl = `${smartContractUrl}/verification/via/flattened-code`;
    const flatRes = await fetch(flatUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        compiler_version: compilerVersion,
        source_code: sourceCode,
        is_optimization_enabled: true,
        optimization_runs: 200,
        evm_version: "default",
        license_type: "mit",
        contract_name: deployment.contractName,
        constructor_args: deployment.constructorArgsEncoded?.replace(/^0x/, "") || "",
        autodetect_constructor_args: true
      })
    });
    const flatText = await flatRes.text();
    console.log(`flattened-code response (${flatRes.status}): ${flatText}`);
  }

  // Poll until is_verified === true (max ~60s)
  for (let attempt = 1; attempt <= 20; attempt++) {
    await new Promise((r) => setTimeout(r, 3000));
    const status = await checkStatus(smartContractUrl);
    console.log(`Poll ${attempt}/20: is_verified=${status.is_verified}, name=${status.name ?? ""}`);
    if (status.is_verified) {
      deployment.verifiedOnBlockscout = true;
      fs.writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2));
      console.log(`Verified on Blockscout: ${baseExplorer}/address/${deployment.contractAddress}#code`);
      return;
    }
  }

  throw new Error("Blockscout verification polling timed out before is_verified became true.");
}

main().catch((err) => {
  console.error("[verify-blockscout error]", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
