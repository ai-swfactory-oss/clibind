#!/usr/bin/env node
import process from 'node:process'
import { fileURLToPath } from 'node:url'

import { createClibindRuntime } from '@ai-swfactory-oss/clibind-runtime'
import { createClibind } from '@ai-swfactory-oss/clibind-sdk'
import { createNodeFiles } from '@ai-swfactory-oss/files/node'
import { createNodeOwnProcess } from '@ai-swfactory-oss/process/node'
import { createNodeTerminal } from '@ai-swfactory-oss/terminal/node'

import opencli from './cli.opencli.json' with { type: 'json' }

void createClibindRuntime({
  ports: {
    terminal: createNodeTerminal(),
    process: createNodeOwnProcess(),
    files: createNodeFiles({ root: '/' }),
  },
}).main(
  {
    argv: process.argv.slice(2),
    env: process.env,
    versionFrom: {
      packageName: '@ai-swfactory-oss/clibind',
      fromPath: fileURLToPath(import.meta.url).slice(1),
    },
    opencli: opencli,
    globals: {},
  },
  () => createClibind({}, { ports: { files: createNodeFiles({ root: process.cwd() }) } }),
  command =>
    command(
      {
        words: ['compile'],
        input: {
          mapping: {
            kind: 'positional',
            type: 'string',
            presence: { kind: 'required' },
          },
        },
        output: 'lines',
        exits: [],
      },
      (sdk, input) =>
        sdk.compile({
          mapping: input.mapping,
        }),
    ),
)
