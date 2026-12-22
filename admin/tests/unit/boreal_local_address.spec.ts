// Added by Op BOREAL (2026-12-22): warning for AI hosts outside the local network.
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { isLocalNetworkAddress } from '../../app/boreal/local_address.js'

test('local addresses', () => {
  for (const u of [
    'http://localhost:11434', 'http://127.0.0.1:11434', 'http://192.168.1.50:11434', '10.0.0.5:11434',
    'http://172.20.1.1', 'http://ollama:11434', 'http://aibox.local:11434', 'http://host.docker.internal:11434',
    'http://[::1]:11434', 'http://[fd12:3456::1]:11434', 'http://100.101.1.2:11434', 'http://nas.home.arpa',
  ]) assert.equal(isLocalNetworkAddress(u), true, u)
})

test('outside addresses', () => {
  for (const u of [
    'https://api.openai.com', 'https://ollama.example.ca:11434', 'http://8.8.8.8:11434',
    'http://172.32.0.1', 'http://192.169.1.1', 'http://[2001:db8::1]', 'not a url at all',
  ]) assert.equal(isLocalNetworkAddress(u), false, u)
})
