import fs from "node:fs"
import path from "node:path"

const PROJECT_TYPES = ["outdoor", "indoor"]

const coresDir = path.resolve("components/cores")
const customsDir = path.resolve("components/customs")
const outputFile = path.resolve("lib/component-registry.generated.ts")

// Ensure base projectType directories exist under both cores and customs
for (const projectType of PROJECT_TYPES) {
  const typeCoreDir = path.join(coresDir, projectType)
  if (!fs.existsSync(typeCoreDir)) {
    fs.mkdirSync(typeCoreDir, { recursive: true })
  }

  const typeCustomDir = path.join(customsDir, projectType)
  if (!fs.existsSync(typeCustomDir)) {
    fs.mkdirSync(typeCustomDir, { recursive: true })
  }
}

const hasDefaultExport = (filePath) => {
  try {
    const content = fs.readFileSync(filePath, "utf-8")
    return /\bexport\s+default\b/.test(content)
  } catch {
    return false
  }
}

/**
 * Collect entry-point component files under a base directory:
 * - Any subfolder entry `index.tsx` / `index.jsx` -> key is its folder path (e.g. "dashboard/group")
 * - Any top-level `.tsx` / `.jsx` with `export default` -> key is filename without extension
 */
const collectEntryPoints = (baseDir, currentDir = baseDir) => {
  if (!fs.existsSync(currentDir)) return []

  const entries = fs
    .readdirSync(currentDir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))

  const results = []
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectEntryPoints(baseDir, fullPath))
      continue
    }

    if (!entry.isFile() || (!entry.name.endsWith(".tsx") && !entry.name.endsWith(".jsx"))) {
      continue
    }

    const relativePath = path.relative(baseDir, fullPath)
    const parsed = path.parse(relativePath)
    const dirSegments = parsed.dir ? parsed.dir.split(path.sep) : []
    const importRelPath = path.posix.join(...dirSegments, parsed.name)

    if (parsed.name === "index" && dirSegments.length > 0) {
      if (hasDefaultExport(fullPath)) {
        results.push({
          key: path.posix.join(...dirSegments),
          importRelPath,
        })
      }
    } else if (dirSegments.length === 0 && parsed.name !== "index") {
      if (hasDefaultExport(fullPath)) {
        results.push({
          key: parsed.name,
          importRelPath,
        })
      }
    }
  }

  return results.sort((a, b) => a.key.localeCompare(b.key))
}

// 1. Scan Core Components by projectType: components/cores/[projectType]/[module]/index.tsx
let typeCoreEntries = ""

for (const projectType of PROJECT_TYPES) {
  const typeCorePath = path.join(coresDir, projectType)
  const entryPoints = collectEntryPoints(typeCorePath)

  if (entryPoints.length > 0) {
    typeCoreEntries += `  ${JSON.stringify(projectType)}: {\n`
    for (const item of entryPoints) {
      const importPath = `@/components/cores/${projectType}/${item.importRelPath}`
      typeCoreEntries += `    ${JSON.stringify(item.key)}: () => import(${JSON.stringify(importPath)}),\n`
    }
    typeCoreEntries += `  },\n`
  }
}

// 2. Scan Custom Components by projectType + projectCode:
//    components/customs/[projectType]/[projectCode]/[module]/index.tsx (or top-level [ComponentName].tsx)
const customTypeDirs = fs.existsSync(customsDir)
  ? fs
      .readdirSync(customsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b))
  : []

const allCustomTypes = Array.from(new Set([...PROJECT_TYPES, ...customTypeDirs]))

let customEntries = ""

for (const projectType of allCustomTypes) {
  const typeCustomPath = path.join(customsDir, projectType)
  if (!fs.existsSync(typeCustomPath)) continue

  const projectCodeDirs = fs
    .readdirSync(typeCustomPath, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b))

  let projectCodeEntries = ""
  for (const projectCode of projectCodeDirs) {
    const projectCodePath = path.join(typeCustomPath, projectCode)
    const entryPoints = collectEntryPoints(projectCodePath)

    if (entryPoints.length > 0) {
      projectCodeEntries += `    ${JSON.stringify(projectCode)}: {\n`
      for (const item of entryPoints) {
        const importPath = `@/components/customs/${projectType}/${projectCode}/${item.importRelPath}`
        projectCodeEntries += `      ${JSON.stringify(item.key)}: () => import(${JSON.stringify(importPath)}),\n`
      }
      projectCodeEntries += `    },\n`
    }
  }

  if (projectCodeEntries) {
    customEntries += `  ${JSON.stringify(projectType)}: {\n${projectCodeEntries}  },\n`
  }
}

const generatedCode = `// ⚠️ AUTO-GENERATED FILE BY scripts/codegen-registry.mjs. DO NOT EDIT DIRECTLY.
import type { ElementType } from "react"

export type LazyComponentLoader = () => Promise<{ default: ElementType }>

// Core Components by Project Type (components/cores/[projectType]/[module]/index.tsx)
export const generatedTypeCores: Record<string, Record<string, LazyComponentLoader>> = {
${typeCoreEntries}}

// Project Custom Components (components/customs/[projectType]/[projectCode]/[module]/index.tsx)
export const generatedCustoms: Record<
  string,
  Record<string, Record<string, LazyComponentLoader>>
> = {
${customEntries}}

// Backward compatibility aliases
export const generatedOverrides = generatedCustoms
export const generatedSharedRegistry: Record<string, LazyComponentLoader> = {}
`

fs.writeFileSync(outputFile, generatedCode.trim() + "\n", "utf-8")
console.log("✓ Component cores & customs lazy registry successfully auto-generated.")
