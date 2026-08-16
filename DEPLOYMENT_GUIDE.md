# ColourPix Website - Production Deployment Guide

## Build Status
✅ Production build completed successfully on 2026-08-16

## Changes Included
- Removed Support navigation tab from main menu
- Blocked access to restricted systems (accounts, cart, checkout, payments, ticketing)
- All other site functionality preserved and proxied to legacy backend

## Deployment Instructions

### Step 1: Prepare Files for Upload
The following files/folders from your project need to be uploaded to the production server:

**Required:**
- `.next/` (entire folder) - compiled Next.js application
- `public/` (entire folder) - static assets
- `server.js` - production server file (MUST INCLUDE)
- `package.json` - dependencies list
- `next.config.ts` - Next.js configuration
- `tsconfig.json` - TypeScript configuration

**If not already on server:**
- `node_modules/` (entire folder) - OR run `npm install` after uploading on the server

### Step 2: Upload to Production Server

**Server Details:**
- Host: pleskon02-prd-hms.host-m.co.za
- Domain: colourpix.co.za
- Connection: SFTP/File Manager in Plesk

**Deployment Path:**
Upload to the home directory where your Node.js application is configured in Plesk.

**Via Plesk File Manager:**
1. Log in to Plesk at your control panel
2. Go to Files section
3. Navigate to your colourpix.co.za home directory
4. Upload `.next/`, `public/`, `server.js`, `package.json`, `next.config.ts`, `tsconfig.json`

**Via SFTP (Alternative):**
Use your favorite SFTP client (WinSCP, Transmit, etc.):
- Connect to pleskon02-prd-hms.host-m.co.za
- Upload files to home directory for colourpix.co.za

### Step 3: Install Dependencies (if not uploading node_modules)

If you uploaded only package.json:
1. Log in to Plesk
2. Go to Domains → colourpix.co.za → Node.js Settings
3. Open terminal and run: `npm install`

### Step 4: Restart Node.js Application

1. Log in to Plesk
2. Go to Domains → colourpix.co.za → Node.js
3. Click "Restart" button to restart the application

### Step 5: Verify Deployment

Open your browser and navigate to: https://www.colourpix.co.za

**Check these items:**
- ✓ Homepage loads
- ✓ Support menu tab is GONE (navigation shows: About Us, Services, Domains, Contact Us)
- ✓ All pages load normally
- ✓ Try accessing blocked pages:
  - https://www.colourpix.co.za/register.php → Should show 404
  - https://www.colourpix.co.za/login.php → Should show 404
  - https://www.colourpix.co.za/cart.php → Should show 404

## Rollback Plan

If you need to rollback to the previous version:
1. Keep a backup of the old `.next/` and `server.js` files
2. Upload them back using the same process
3. Restart the Node.js application

## Environment Variables

No new environment variables are required. The application uses:
- `LEGACY_ORIGIN=https://www.colourpix.co.za` (configured in code)
- Port: 3000 (configured in Plesk)

## Support

If you encounter issues:
1. Check Plesk error logs (Domains → colourpix.co.za → Error Logs)
2. Verify Node.js version is >= 20.9.0 (check in Plesk Node.js settings)
3. Ensure all required files were uploaded
4. Restart the application after uploading files

---

**Built:** 2026-08-16  
**Next.js Version:** 16.2.10  
**Node.js Required:** >= 20.9.0
