import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const services = ["front-end_Noirise"];

const errors = [];
const sharedComponentNames = ["PageShell", "ActionButton", "Panel", "PanelHeader", "Modal", "Field"];

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

for (const service of services) {
  const serviceRoot = join(root, service);
  const planPath = join(serviceRoot, "plan.md");
  const packagePath = join(serviceRoot, "package.json");
  const appRoot = join(serviceRoot, "app");
  const layoutPath = join(appRoot, "layout.tsx");
  const nextConfigPath = join(serviceRoot, "next.config.ts");

  if (!existsSync(planPath)) errors.push(`${service}: missing plan.md`);

  if (!existsSync(packagePath)) {
    errors.push(`${service}: missing package.json`);
  } else {
    const packageJson = JSON.parse(readFileSync(packagePath, "utf8"));
    if (packageJson.dependencies?.["@kitchenflow/ui"] !== "*") {
      errors.push(`${service}: @kitchenflow/ui workspace dependency is missing`);
    }
    if (!packageJson.dependencies?.next) {
      errors.push(`${service}: Next.js dependency is missing`);
    }
  }

  if (!existsSync(nextConfigPath)) {
    errors.push(`${service}: missing next.config.ts`);
  }

  if (!existsSync(layoutPath)) {
    errors.push(`${service}: missing app/layout.tsx`);
  } else {
    const layoutSource = readFileSync(layoutPath, "utf8");
    const sharedStyleIndex = layoutSource.indexOf('import "@kitchenflow/ui/styles.css"');
    const localStyleIndex = layoutSource.indexOf('src/index.css"');
    if (sharedStyleIndex < 0) {
      errors.push(`${service}: shared UI styles are not imported before local styles`);
    } else if (localStyleIndex >= 0 && sharedStyleIndex > localStyleIndex) {
      errors.push(`${service}: shared UI styles must be imported before local styles`);
    }
  }

  if (!existsSync(appRoot) || !sourceFiles(appRoot).some((file) => file.endsWith("page.tsx"))) {
    errors.push(`${service}: App Router page is missing`);
  }

  for (const legacyPath of ["vite.config.ts", "index.html", join("src", "main.tsx")]) {
    if (existsSync(join(serviceRoot, legacyPath))) {
      errors.push(`${service}: legacy Vite entry ${legacyPath} must be removed`);
    }
  }

  const sourceRoot = join(serviceRoot, "src");
  if (existsSync(sourceRoot)) {
    for (const file of sourceFiles(sourceRoot)) {
      const source = readFileSync(file, "utf8");
      for (const name of sharedComponentNames) {
        const duplicate = new RegExp(`(?:function|const)\\s+${name}\\b`);
        if (duplicate.test(source)) {
          errors.push(`${service}: ${name} is redefined in ${file.slice(root.length + 1)}; use @kitchenflow/ui`);
        }
      }
    }
  }
}

if (!existsSync(join(root, "foundation", "packages", "ui", "src", "index.ts"))) {
  errors.push("foundation: @kitchenflow/ui package is missing");
}

if (errors.length) {
  console.error("Noirise UI consistency check failed:\n");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Noirise UI consistency check passed for ${services.length} frontend application.`);
