#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

// Function to modify package.json file
function modifyPackageJson(packagePath) {
  const packageJsonPath = path.join(packagePath, "package.json");
  let packageJson = require(packageJsonPath);

  packageJson.main = "./dist/index.js";
  packageJson.types = "./dist/index.d.ts";

  fs.writeFileSync(
    packageJsonPath,
    JSON.stringify(packageJson, null, 2) + "\n"
  );
}

// The directories of the workspace packages, from the root package.json's "workspaces"
function workspaceDirs() {
  const rootPackageJson = require(path.join(__dirname, "package.json"));
  const dirs = [];
  for (const pattern of rootPackageJson.workspaces) {
    if (pattern.endsWith("/*")) {
      const parent = path.join(__dirname, pattern.slice(0, -2));
      for (const entry of fs.readdirSync(parent)) {
        dirs.push(path.join(parent, entry));
      }
    } else {
      dirs.push(path.join(__dirname, pattern));
    }
  }
  return dirs.filter((dir) =>
    fs.existsSync(path.join(dir, "package.json"))
  );
}

// changeset publish publishes with `npm publish`, which, unlike the `pnpm publish` it used
// before the move to Bun, keeps "workspace:" specs as they are. Replace them with the
// versions of the workspace packages, the way pnpm publish did: "workspace:*" becomes the
// exact version, "workspace:^" and "workspace:~" a ^ or ~ range, "workspace:<range>" the range.
function resolveWorkspaceProtocol() {
  const packages = workspaceDirs().map((dir) => ({
    dir,
    packageJson: JSON.parse(
      fs.readFileSync(path.join(dir, "package.json"), "utf8")
    ),
  }));
  const versions = new Map(
    packages.map(({ packageJson }) => [packageJson.name, packageJson.version])
  );
  for (const { dir, packageJson } of packages) {
    if (packageJson.private) {
      continue;
    }
    let changed = false;
    for (const field of [
      "dependencies",
      "devDependencies",
      "peerDependencies",
      "optionalDependencies",
    ]) {
      for (const [name, spec] of Object.entries(packageJson[field] ?? {})) {
        if (!spec.startsWith("workspace:")) {
          continue;
        }
        const range = spec.slice("workspace:".length);
        const version = versions.get(name);
        if (!version) {
          throw new Error(
            `${packageJson.name}: ${name}@${spec} is not a workspace package with a version`
          );
        }
        packageJson[field][name] =
          range === "*"
            ? version
            : range === "^" || range === "~"
            ? range + version
            : range;
        changed = true;
      }
    }
    if (changed) {
      fs.writeFileSync(
        path.join(dir, "package.json"),
        JSON.stringify(packageJson, null, 2) + "\n"
      );
    }
  }
}

function main() {
  try {
    // List of packages
    const packages = ["worker-api", "types", "worker", "pg-driver", "hub"];

    // Modify package.json for each package
    packages.forEach((pkg) => {
      const packagePath = path.join(__dirname, "packages", pkg);
      modifyPackageJson(packagePath);
    });

    resolveWorkspaceProtocol();
  } catch (error) {
    console.error("An error occurred:", error);
    process.exit(1);
  }
}

main();
