# Railway Deployment Guide

## ✅ Fixed Issues

The error `Railpack could not determine how to build the app` has been resolved by:

1. **Updated `railway.json`** - Added build command
2. **Updated `Procfile`** - Added build command
3. **Created `start.sh`** - Fallback startup script

---

## 🚀 Deployment Steps

### Step 1: Push Changes to GitHub
```bash
git add .
git commit -m "Add Railway deployment configuration"
git push origin feature/OrderExecutionEngine
```

### Step 2: Connect to Railway
1. Go to [railway.app](https://railway.app)
2. Click "New Project"
3. Select "Deploy from GitHub repo"
4. Choose your repository: `Kollideep/order_execution_engine`
5. Select branch: `feature/OrderExecutionEngine`

### Step 3: Configure Environment Variables
In Railway dashboard, add these variables:

```
NODE_ENV=production
PORT=3000
LOG_LEVEL=info

# PostgreSQL
DB_HOST=<railway-postgres-host>
DB_PORT=5432
DB_NAME=order_execution
DB_USER=postgres
DB_PASSWORD=<railway-postgres-password>

# Redis
REDIS_HOST=<railway-redis-host>
REDIS_PORT=6379
REDIS_DB=0

# Order Processing
MAX_CONCURRENT_ORDERS=10
ORDER_TIMEOUT_MS=30000
RETRY_MAX_ATTEMPTS=3
RETRY_BACKOFF_MS=1000

# DEX
DEX_QUOTE_DELAY_MS=200
DEX_EXECUTION_DELAY_MS=2500
```

### Step 4: Add PostgreSQL Plugin
1. In Railway project, click "Add"
2. Select "PostgreSQL"
3. Railway will auto-populate `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`

### Step 5: Add Redis Plugin
1. In Railway project, click "Add"
2. Select "Redis"
3. Railway will auto-populate `REDIS_HOST`, `REDIS_PORT`

### Step 6: Deploy
1. Railway automatically deploys on push
2. Watch the build logs in the dashboard
3. Once deployed, you'll get a public URL

---

## 📋 Configuration Files Explained

### railway.json
```json
{
  "$schema": "https://railway.app/railway.schema.json",
  "build": {
    "builder": "NIXPACKS"  // Uses Nixpacks for Node.js detection
  },
  "deploy": {
    "startCommand": "npm run build && npm start",  // Build then start
    "restartPolicyType": "ON_FAILURE",
    "restartPolicyMaxRetries": 5
  }
}
```

### Procfile
```
web: npm run build && npm start
```
- Tells Railway how to start the app
- Builds TypeScript first, then runs compiled code

### start.sh
```bash
#!/bin/bash
npm run build
npm start
```
- Fallback startup script
- Useful for local testing
- Make executable: `chmod +x start.sh`

---

## 🔍 Build Process

When you push to Railway:

```
1. Railway detects Node.js project
2. Runs: npm install (installs dependencies)
3. Runs: npm run build (compiles TypeScript to dist/)
4. Runs: npm start (starts dist/index.js)
5. App listens on PORT (default 3000)
```

---

## ✅ Verification

After deployment, verify your app:

### Check Health Endpoint
```bash
curl https://<your-railway-url>/health
# Should return: {"status":"ok","timestamp":"..."}
```

### Test API Endpoint
```bash
curl -X POST https://<your-railway-url>/api/orders/execute \
  -H "Content-Type: application/json" \
  -d '{
    "type": "market",
    "tokenIn": "SOL",
    "tokenOut": "USDC",
    "amountIn": 1.5,
    "slippage": 0.01,
    "userId": "user123"
  }'
```

### Check WebSocket
```javascript
const ws = new WebSocket('wss://<your-railway-url>/ws/orders/{orderId}');
ws.onmessage = (event) => console.log('Update:', event.data);
```

---

## 🐛 Troubleshooting

### Build Fails: "Cannot find module"
**Solution:** Ensure all dependencies are in `package.json`
```bash
npm install --save <missing-package>
```

### Build Fails: "TypeScript compilation error"
**Solution:** Check TypeScript errors locally
```bash
npm run build
```

### App Crashes: "Port already in use"
**Solution:** Railway assigns PORT via environment variable
```typescript
const port = parseInt(process.env.PORT || '3000', 10);
```

### Database Connection Fails
**Solution:** Verify environment variables in Railway dashboard
```bash
# Check connection string
echo $DB_HOST
echo $DB_PORT
echo $DB_NAME
```

### Redis Connection Fails
**Solution:** Verify Redis plugin is added and variables are set
```bash
echo $REDIS_HOST
echo $REDIS_PORT
```

---

## 📊 Monitoring

### View Logs
1. Go to Railway dashboard
2. Click your project
3. Click "Logs" tab
4. Filter by service

### View Metrics
1. Click "Metrics" tab
2. Monitor CPU, Memory, Network

### View Deployments
1. Click "Deployments" tab
2. See deployment history
3. Rollback if needed

---

## 🔄 Continuous Deployment

Railway automatically deploys when you push:

```bash
# Make changes
git add .
git commit -m "Your message"
git push origin feature/OrderExecutionEngine

# Railway automatically:
# 1. Detects push
# 2. Clones repository
# 3. Installs dependencies
# 4. Builds TypeScript
# 5. Starts application
# 6. Routes traffic to new deployment
```

---

## 📈 Scaling

### Increase Resources
1. Go to Railway dashboard
2. Click your service
3. Click "Settings"
4. Adjust CPU and Memory
5. Railway restarts with new resources

### Multiple Instances
1. Click "Settings"
2. Set "Replicas" to desired number
3. Railway load-balances traffic

---

## 🔐 Security

### Environment Variables
- Never commit `.env` files
- Use Railway dashboard for secrets
- Railway encrypts all variables

### Database
- PostgreSQL runs in private network
- Only accessible from your app
- Use strong passwords

### Redis
- Redis runs in private network
- Only accessible from your app
- No public access

---

## 💰 Pricing

Railway pricing (as of 2024):
- **Free tier:** $5/month credit
- **Pay-as-you-go:** $0.000463/CPU-hour, $0.0000231/GB-hour
- **Typical app:** ~$10-20/month

---

## 📞 Support

### Railway Docs
- https://docs.railway.app

### Common Issues
- https://docs.railway.app/troubleshoot

### Community
- Discord: https://discord.gg/railway

---

## ✨ Next Steps

1. ✅ Push changes to GitHub
2. ✅ Connect Railway to GitHub
3. ✅ Add PostgreSQL plugin
4. ✅ Add Redis plugin
5. ✅ Set environment variables
6. ✅ Deploy
7. ✅ Verify endpoints
8. ✅ Monitor logs

Your Order Execution Engine is ready for production! 🚀
