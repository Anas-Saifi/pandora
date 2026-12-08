import { Template, waitForPort } from "e2b"

export const template = Template()
  .fromDockerfile("e2b.Dockerfile")
  .setStartCmd("/compile_page.sh", waitForPort(3000))