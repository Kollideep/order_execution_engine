# Deployment Guide - Order Execution Engine

## Quick Start (Railway.app - Recommended)

Railway.app is the **easiest and fastest** way to deploy this application with free PostgreSQL and Redis.

### 5-Minute Setup

1. **Create GitHub repository**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/your-username/order-execution-engine.git
   git push -u origin main
   ```

2. **Sign up at [railway.app](https://railway.app)**
   - Click "Start a New Project"
   - Select "Deploy from GitHub repo"
   - Authorize and select your repository

3. **Railway auto-detects and deploys**
   - Automatically detects Node.js
   - Creates web service
   - Builds and deploys

4. **Add PostgreSQL**
   - In Railway dashboard, click "Add Service"
   - Select "PostgreSQL"
   - Railway auto-configures environment variables

5. **Add Redis**
   - Click "Add Service" again
   - Select "Redis"
   - Railway auto-configures environment variables

6. **Your public URL is ready!**
   ```
   https://order-execution-engine-prod.up.railway.app
   ```

## Deployment Options Comparison

| Platform | Cost | Setup Time | Database | Redis | WebSocket | Notes |
|----------|------|-----------|----------|-------|-----------|-------|
| **Railway** | Free tier | 5 min | ✅ Free | ✅ Free | ✅ | **Recommended** |
| **Render** | Free tier | 10 min | ✅ Free | ⚠️ External | ✅ | Good alternative |
| **Heroku** | Paid ($7+) | 10 min | ✅ Paid | ✅ Paid | ✅ | Simple CLI |
| **Docker** | Self-hosted | 15 min | 🔧 Manual | 🔧 Manual | ✅ | Full control |

## Detailed Setup Instructions

### Railway.app (Recommended)

#### Prerequisites
- GitHub account with repository
- Railway account (free)

#### Step-by-Step

1. **Push to GitHub**
   ```bash
   git push origin main
   ```

2. **Go to [railway.app](https://railway.app)**
   - Click "Start a New Project"
   - Select "Deploy from GitHub repo"
   - Authorize GitHub access
   - Select `order-execution-engine` repository

3. **Wait for initial deployment** (2-3 minutes)
   - Railway auto-detects Node.js
   - Runs `npm install && npm run build`
   - Starts with `npm start`

4. **Add PostgreSQL**
   ```
   Dashboard → Add Service → PostgreSQL
   ```
   - Select free tier
   - Railway auto-creates database
   - Environment variables auto-set:
     - `POSTGRES_HOST`
     - `POSTGRES_PORT`
     - `POSTGRES_DB`
     - `POSTGRES_USER`
     - `POSTGRES_PASSWORD`

5. **Add Redis**
   ```
   Dashboard → Add Service → Redis
   ```
   - Select free tier
   - Environment variables auto-set:
     - `REDIS_HOST`
     - `REDIS_PORT`

6. **Verify Environment Variables**
   - Go to your web service settings
   - Click "Variables"
   - Should see all database and Redis variables
   - Add any missing from `.env.example`:
     ```
     NODE_ENV=production
     PORT=3000
     LOG_LEVEL=info
     MAX_CONCURRENT_ORDERS=10
     ORDER_TIMEOUT_MS=30000
     RETRY_MAX_ATTEMPTS=3
     RETRY_BACKOFF_MS=1000
     DEX_QUOTE_DELAY_MS=200
     DEX_EXECUTION_DELAY_MS=2500
     ```

7. **Get Your Public URL**
   - Dashboard shows: `https://order-execution-engine-prod.up.railway.app`
   - Test: `curl https://order-execution-engine-prod.up.railway.app/health`

#### Troubleshooting Railway

**Build fails**
- Check logs: Dashboard → Logs
- Ensure `npm run build` works locally: `npm run build`
- Verify Node.js version: `node --version` (should be 18+)

**Database connection fails**
- Verify PostgreSQL service is running: Dashboard → Services
- Check environment variables are set
- Restart web service: Dashboard → Redeploy

**Redis connection fails**
- Verify Redis service is running
- Check `REDIS_HOST` and `REDIS_PORT` are set
- Restart web service

---

### Render.com (Alternative)

#### Prerequisites
- GitHub account
- Render account (free)

#### Step-by-Step

1. **Push to GitHub**
   ```bash
   git push origin main
   ```

2. **Go to [render.com](https://render.com)**
   - Click "New +"
   - Select "Web Service"
   - Connect GitHub repository
   - Select `order-execution-engine`

3. **Configure Web Service**
   - **Name**: `order-execution-engine`
   - **Environment**: `Node`
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Plan**: Free

4. **Add PostgreSQL**
   - Click "New +"
   - Select "PostgreSQL"
   - **Name**: `order-execution-db`
   - **Plan**: Free

5. **Add Redis** (via Redis Cloud)
   - Sign up at [redis.com/cloud](https://redis.com/cloud)
   - Create free database
   - Get connection string
   - Add to web service environment variables:
     ```
     REDIS_HOST=your-redis-host
     REDIS_PORT=your-redis-port
     ```

6. **Set Environment Variables**
   - Web Service → Environment
   - Add all variables from `.env.example`
   - PostgreSQL variables auto-populated

7. **Deploy**
   - Render auto-deploys on push
   - Public URL: `https://order-execution-engine.onrender.com`

#### Troubleshooting Render

**Free tier goes to sleep**
- Render pauses free services after 15 minutes of inactivity
- Use paid tier for production
- Or use Railway (better free tier)

**Build timeout**
- Increase build timeout in service settings
- Ensure `npm run build` completes in <15 minutes

---

### Heroku (Paid Option)

#### Prerequisites
- Heroku CLI installed
- Heroku account (credit card required)

#### Step-by-Step

1. **Install Heroku CLI**
   ```bash
   npm install -g heroku
   ```

2. **Login to Heroku**
   ```bash
   heroku login
   ```

3. **Create Heroku App**
   ```bash
   heroku create order-execution-engine
   ```

4. **Add PostgreSQL**
   ```bash
   heroku addons:create heroku-postgresql:hobby-dev
   ```

5. **Add Redis**
   ```bash
   heroku addons:create heroku-redis:premium-0
   ```

6. **Set Environment Variables**
   ```bash
   heroku config:set NODE_ENV=production
   heroku config:set LOG_LEVEL=info
   heroku config:set MAX_CONCURRENT_ORDERS=10
   # ... set other variables
   ```

7. **Deploy**
   ```bash
   git push heroku main
   ```

8. **View Logs**
   ```bash
   heroku logs --tail
   ```

9. **Public URL**
   ```
   https://order-execution-engine.herokuapp.com
   ```

---

### Docker (Self-Hosted)

#### Prerequisites
- Docker installed
- Server with Docker support (VPS, cloud VM, etc.)

#### Build and Run

1. **Build Docker image**
   ```bash
   docker build -t order-execution-engine .
   ```

2. **Run with Docker Compose**
   ```bash
   docker-compose up -d
   ```

3. **Access**
   ```
   http://localhost:3000
   ```

#### With External Services

If using managed PostgreSQL and Redis:

```bash
docker run -d \
  -p 3000:3000 \
  -e DB_HOST=your-db-host \
  -e DB_PORT=5432 \
  -e DB_NAME=order_execution \
  -e DB_USER=postgres \
  -e DB_PASSWORD=your-password \
  -e REDIS_HOST=your-redis-host \
  -e REDIS_PORT=6379 \
  order-execution-engine
```

---

## Testing Deployed Application

### Health Check
```bash
curl https://your-public-url/health
```

Expected response:
```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Submit Order
```bash
curl -X POST https://your-public-url/api/orders/execute \
  -H "Content-Type: application/json" \
  -d '{
    "type": "market",
    "tokenIn": "SOL",
    "tokenOut": "USDC",
    "amountIn": 100,
    "slippage": 0.01,
    "userId": "user-123"
  }'
```

Expected response (202 Accepted):
```json
{
  "orderId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "pending"
}
```

### Get Order Status
```bash
curl https://your-public-url/api/orders/550e8400-e29b-41d4-a716-446655440000
```

### Queue Statistics
```bash
curl https://your-public-url/api/queue/stats
```

### WebSocket Connection
```bash
# Using wscat (npm install -g wscat)
wscat -c wss://your-public-url/ws/orders/550e8400-e29b-41d4-a716-446655440000
```

---

## Monitoring & Logs

### Railway
- Dashboard → Logs tab
- Real-time log streaming
- Filter by service

### Render
- Dashboard → Logs
- Search and filter capabilities

### Heroku
```bash
heroku logs --tail
heroku logs --source app
heroku logs --source web
```

### Docker
```bash
docker logs -f container-id
```

---

## Custom Domain Setup

### Railway
1. Go to service settings
2. Click "Custom Domain"
3. Add your domain
4. Update DNS records (CNAME)

### Render
1. Go to service settings
2. Click "Custom Domain"
3. Add your domain
4. Update DNS records

### Heroku
```bash
heroku domains:add www.yourdomain.com
```

---

## Performance Optimization

### Database Optimization
- Add indexes (already done in migration)
- Monitor slow queries
- Use connection pooling (pg-pool)

### Redis Optimization
- Monitor memory usage
- Set appropriate eviction policies
- Use Redis Cloud for better performance

### Application Optimization
- Increase `MAX_CONCURRENT_ORDERS` if needed
- Adjust `DEX_QUOTE_DELAY_MS` for faster quotes
- Monitor queue depth

---

## Cost Estimation

### Railway (Recommended)
- **Free tier**: $0/month
  - 500 hours/month compute
  - 5GB storage
  - Sufficient for development/testing

- **Paid tier**: $5-20/month
  - Unlimited compute
  - More storage
  - Better performance

### Render
- **Free tier**: $0/month (with limitations)
  - Services sleep after 15 min inactivity
  - Not suitable for production

- **Paid tier**: $7+/month
  - Always running
  - Better performance

### Heroku
- **Minimum**: $7/month (web dyno)
- **With database**: $9+/month
- **With Redis**: $15+/month

---

## Troubleshooting

### Application won't start
1. Check logs for errors
2. Verify environment variables are set
3. Ensure database migrations ran
4. Check Node.js version compatibility

### Database connection errors
1. Verify database service is running
2. Check connection string in environment variables
3. Ensure database user has correct permissions
4. Test connection locally first

### WebSocket connection fails
1. Verify WebSocket support is enabled
2. Check firewall/proxy settings
3. Use `wss://` for HTTPS connections
4. Check browser console for errors

### Performance issues
1. Monitor queue depth
2. Check database query performance
3. Verify Redis is working
4. Increase concurrent workers if needed

---

## Next Steps

1. **Deploy to Railway** (recommended)
2. **Test all endpoints** with provided curl commands
3. **Monitor logs** for any issues
4. **Set up custom domain** (optional)
5. **Configure alerts** for errors
6. **Scale up** if needed

---

## Support

For issues:
1. Check logs in platform dashboard
2. Review error messages
3. Test locally first
4. Check platform documentation
5. Open issue on GitHub

