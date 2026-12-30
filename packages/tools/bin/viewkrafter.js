#!/usr/bin/env node
import { main } from '../dist/node.js'

const code = await main(process.argv.slice(2))
if (code !== undefined) process.exitCode = code
