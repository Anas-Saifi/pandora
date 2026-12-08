import "dotenv/config"
import { Template, defaultBuildLogger } from "e2b"
import { template } from "./template"
import path from "node:path"
import dotenv from "dotenv"

dotenv.config({ path: path.resolve(__dirname, "../../.env") })
async function main() {
  await Template.build(template, "nextjs-app", {
    cpuCount: 4,
    memoryMB: 4096,
    onBuildLogs: defaultBuildLogger(),
  })
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})