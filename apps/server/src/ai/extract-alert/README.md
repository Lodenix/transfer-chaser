# Alert extraction

`extractAlert()` reads a transfer receipt and returns the contract fields with a confidence and source quote for each value. It supports image files and PDFs. It rejects uploads when it detects sensitive data such as a PIN, BVN, password, one-time code, or full card number.

## Local setup

1. Install the workspace dependencies from the repository root:

   ```sh
   npm install
   ```

2. Add a local Gemini key to the ignored root `.env` file:

   ```dotenv
   GEMINI_API_KEY=your-local-key
   AI_MODEL=gemini-3.5-flash-lite
   ```

   `AI_MODEL` is optional. The default model is `gemini-3.5-flash-lite`. The key is for local development; the Sprite uses the connector gateway.

## Synthetic evaluation

The synthetic fixtures are in `fixtures/receipts.json`. The evaluator creates receipt images from those made-up values, sends them through extraction, and prints a score for every field and a quote-verification total.

Run it from the repository root:

```sh
npm run eval:ai
```

The command exits with a failure code if an amount or reference is wrong, or if a returned quote is missing from the extracted source text.

## Local image and PDF evaluation

Keep consented real receipt files outside the repository. Set one path with `AI_EVAL_IMAGE_PATH`, or set several paths with `AI_EVAL_IMAGE_PATHS` separated by semicolons. For example, in the root `.env` on Windows:

```dotenv
AI_EVAL_IMAGE_PATHS=C:\Users\you\Downloads\receipt.jpg;C:\Users\you\Downloads\receipt.pdf
```

Run the image evaluation from the repository root:

```sh
npm run eval:ai:image
```

The evaluator prints all extracted fields, confidence values, evidence quotes, quote checks, and redacted source text for each file. It also runs a synthetic visible-PIN rejection check. Receipt paths are not printed. Keep eval output local; do not paste real receipt results into repository files or commit them.

To evaluate another group of files, replace the paths in `.env` and rerun the command. The single-path `AI_EVAL_IMAGE_PATH` setting remains supported.

## Tests

Run the repository tests from the root:

```sh
npm test
```

The extraction unit tests use made-up inputs and a fake Gemini client, so they do not need a key or network access.
