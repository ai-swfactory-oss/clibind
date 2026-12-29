import { describe, expect, it } from 'vitest'

import { openCliText } from './opencli'

const DOCUMENT = `{
  "opencli": "0.1",
  "info": {
    "title": "calls",
    "version": "7.8.9"
  },
  "command": {
    "name": "calls",
    "description": "Reads phone calls.",
    "hidden": false,
    "options": [],
    "arguments": [],
    "commands": [],
    "exitCodes": [],
    "metadata": []
  }
}
`

describe('the OpenCLI document', () => {
  it('the OpenCLI document holds the template with the version in its info', () => {
    expect(
      openCliText(
        {
          opencli: '0.1',
          info: { title: 'calls' },
          command: {
            name: 'calls',
            description: 'Reads phone calls.',
            hidden: false,
            options: [],
            arguments: [],
            commands: [],
            exitCodes: [],
            metadata: [],
          },
        },
        '7.8.9',
      ),
    ).toStrictEqual({ ok: true, value: DOCUMENT })
  })
})
