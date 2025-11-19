#!/bin/bash

# Build the TypeScript code
echo "Building TypeScript..."
npm run build

# Check if build was successful
if [ $? -ne 0 ]; then
  echo "Build failed!"
  exit 1
fi

# Start the application
echo "Starting application..."
npm start
