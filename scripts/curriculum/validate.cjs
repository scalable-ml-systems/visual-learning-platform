const { command } = require("./commands.cjs");
async function main() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  command("validate", process.argv[2], {
    unit: JSON.parse(Buffer.concat(chunks).toString("utf8")),
  });
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
