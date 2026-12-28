/**
 * Live Docker sandbox tests — ONLY run when Docker is installed locally:
 *   RUN_SANDBOX_TESTS=1 node --test tests/code-executor-sandbox.live.test.mjs
 *
 * Tests real attack scenarios inside disposable --network=none containers:
 *   - Infinite loop (wall-clock timeout & container kill)
 *   - Fork bomb (blocked by --pids-limit=64)
 *   - Excess memory (killed by --memory=128m --memory-swap=128m)
 *   - Huge output flood (capped at 32 KB and terminated)
 *   - Network access attempt (blocked by --network=none)
 *   - Reading host secrets / writing system files (blocked by clean env + --read-only)
 *   - Normal programs across supported languages
 */
import { describe, it } from "node:test"
import assert from "node:assert/strict"
import crypto from "node:crypto"
import http from "node:http"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const executor = require("../code-executor/server.js")

const enabled = process.env.RUN_SANDBOX_TESTS === "1"

describe("live Docker sandbox security & language checks", { skip: !enabled }, () => {
  const runPayload = async (payload) => {
    const secret = crypto.randomBytes(24).toString("hex")
    const server = executor.createServer(secret)
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
    const { port } = server.address()
    try {
      return await new Promise((resolve, reject) => {
        const body = JSON.stringify(payload)
        const req = http.request(
          {
            hostname: "127.0.0.1",
            port,
            path: "/execute",
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Content-Length": Buffer.byteLength(body),
              Authorization: `Bearer ${secret}`,
            },
          },
          (res) => {
            let data = ""
            res.on("data", (c) => (data += c))
            res.on("end", () => resolve(JSON.parse(data)))
          },
        )
        req.on("error", reject)
        req.write(body)
        req.end()
      })
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  }

  it("stops an infinite loop via timeout", async () => {
    const res = await runPayload({ language: "python", code: "while True: pass", timeoutMs: 1000 })
    assert.equal(res.tle, true)
  })

  it("blocks a fork bomb via pids-limit", async () => {
    const res = await runPayload({
      language: "python",
      code: "import os\nfor _ in range(200):\n    if os.fork() == 0: pass",
      timeoutMs: 2000,
    })
    assert.ok(res.error || res.tle)
  })

  it("kills excess memory allocation", async () => {
    const res = await runPayload({
      language: "python",
      code: "a = bytearray(512 * 1024 * 1024)\nprint(len(a))",
      timeoutMs: 3000,
    })
    assert.ok(res.error)
  })

  it("caps and terminates huge output floods", async () => {
    const res = await runPayload({
      language: "python",
      code: "while True: print('A' * 4096)",
      timeoutMs: 3000,
    })
    assert.equal(res.outputTruncated, true)
    assert.ok(Buffer.byteLength(res.output, "utf8") <= executor.MAX_OUTPUT_BYTES)
  })

  it("blocks outbound network access", async () => {
    const res = await runPayload({
      language: "python",
      code: "import socket; socket.create_connection(('1.1.1.1', 53), timeout=1)",
      timeoutMs: 2000,
    })
    assert.ok(res.error)
  })

  it("exposes no host secrets and blocks writes to system files", async () => {
    const res = await runPayload({
      language: "python",
      code: [
        "import os",
        "assert 'EXECUTOR_SECRET' not in os.environ",
        "assert 'MONGODB_URI' not in os.environ",
        "try:",
        "    open('/etc/evil', 'w').write('x')",
        "    raise SystemExit(2)",
        "except OSError:",
        "    print('isolated-ok')",
      ].join("\n"),
      timeoutMs: 2000,
    })
    assert.equal(res.output.trim(), "isolated-ok")
  })

  const normalPrograms = [
    ["python", "print(int(input()) * 2)", "21", "42"],
    ["javascript", "const fs=require('fs');console.log(Number(fs.readFileSync(0,'utf8').trim())*2)", "21", "42"],
    ["typescript", "const fs=require('fs');const n:number=Number(fs.readFileSync(0,'utf8').trim());console.log(n*2)", "21", "42"],
    ["c", "#include <stdio.h>\nint main(){int n;scanf(\"%d\",&n);printf(\"%d\",n*2);return 0;}", "21", "42"],
    ["c++", "#include <iostream>\nint main(){int n;std::cin>>n;std::cout<<n*2;return 0;}", "21", "42"],
    ["java", "import java.util.*;public class Main{public static void main(String[]a){Scanner s=new Scanner(System.in);System.out.print(s.nextInt()*2);}}", "21", "42"],
    ["go", "package main\nimport \"fmt\"\nfunc main(){var n int;fmt.Scan(&n);fmt.Print(n*2)}", "21", "42"],
    ["csharp", "using System;class P{static void Main(){int n=int.Parse(Console.ReadLine());Console.Write(n*2);}}", "21", "42"],
    ["kotlin", "fun main(){val n=readln().trim().toInt();print(n*2)}", "21", "42"],
    ["swift", "if let s=readLine(),let n=Int(s){print(n*2,terminator:\"\")}", "21", "42"],
  ]

  for (const [language, code, stdin, expected] of normalPrograms) {
    it(`runs normal ${language} program`, async () => {
      const res = await runPayload({ language, code, stdin, timeoutMs: 8000 })
      assert.equal(res.error, "")
      assert.equal(res.output.trim(), expected)
    })
  }
})
