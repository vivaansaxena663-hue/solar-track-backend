# Solar Backend API

Backend API for Solar Tracking Application

## Endpoints

- POST /api/register - Register new user
- POST /api/login - Login user
- GET /api/user - Get user profile (requires auth)
- GET /api/panels - Get all panels (requires auth)
- POST /api/panels - Save panels (requires auth)
- DELETE /api/panels - Delete all panels (requires auth)

## Setup

1. Install dependencies: `npm install`
2. Set environment variables in .env
3. Run: `npm start`
```

---

### **🌐 Step 2: Deploy to Render**

**A. Create GitHub Repository:**

1. Go to https://github.com/new
2. Repository name: `solar-backend`
3. Make it Public
4. Click "Create repository"
5. Upload all your backend files to this repo (you can use GitHub Desktop or command line)

**B. Create PostgreSQL Database:**

1. Go to https://render.com (sign up if needed)
2. Click **"New +"** → **"PostgreSQL"**
3. Settings:
   - **Name:** `solar-database`
   - **Database:** `solar_db`
   - **User:** `solar_user`
   - **Region:** Choose closest to you
   - **PostgreSQL Version:** 15 (or latest)
   - **Plan:** Free
4. Click **"Create Database"**
5. ⚠️ **IMPORTANT:** Copy the **"Internal Database URL"** (starts with `postgresql://...`)
6. Save this URL somewhere safe!

**C. Deploy Web Service:**

1. In Render dashboard, click **"New +"** → **"Web Service"**
2. Click **"Connect account"** to link your GitHub
3. Find and select your `solar-backend` repository
4. Fill in details:
   - **Name:** `solar-backend-api` (must be unique)
   - **Region:** Same as database
   - **Branch:** `main`
   - **Root Directory:** (leave empty)
   - **Environment:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free

5. **Environment Variables** - Click "Add Environment Variable" for each:
```
   DATABASE_URL = [paste your Internal Database URL here]
   JWT_SECRET = solar-super-secret-key-12345-change-this
   NODE_ENV = production