#!/bin/bash
set -e
npm install
npm run expo:static:build
npm run server:build
