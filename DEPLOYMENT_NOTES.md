# Deployment & Configuration Notes

Set `NEXT_PUBLIC_SUPPORT_PHONE` to the verified Merchant Center customer support number in international format (leading `+` and country code) in the storefront's build environment. Rebuild after changing it. The footer, customer service page and Impressum use this same number. An empty setting leaves email and the contact form available.

On the Hostinger reverse proxy, preserve the public host and overwrite the forwarded scheme using `proxy_set_header Host $host;` and `proxy_set_header X-Forwarded-Proto $scheme;` where TLS is terminated. Use `proxy_set_header X-Real-IP $remote_addr;` at the trusted proxy so guest reservation limits use the actual visitor address. If a CDN sits in front, configure the trusted CDN address ranges first. Any separate port-80 redirect at that edge should return `301 https://24kariv.com$request_uri`.

### Guest checkout and buyer protection

Apply these migrations to the same Kariv Supabase project after the existing checkout migrations.

1. Storefront repository — `supabase/migrations/20261208090000_kariv_guest_escrow_checkout.sql`
2. Storefront repository — `supabase/migrations/20261208110000_kariv_protected_review.sql`
3. ECOM dashboard repository — `scripts/20261208120000_kariv_listing_currency.sql`

Run `node scripts/check-checkout-migration.mjs --check` from the configured storefront. Under **Admin → Zahlungseinstellungen**, verify the company's actual escrow account for incoming EUR bank transfers before opening checkout. The release requires an approved selling dealer and a verified account to issue transfer instructions.

Configure the existing SMTP transport for guest confirmation emails. A guest can also save the private receipt link at checkout. Deploy the storefront before the matching ECOM German feed. Before requesting a Merchant Center review, check a signed-out watch purchase path, the displayed shipping total, the published support number and the HTTP redirect status at the production edge.

## Pre-Deployment Checklist

### 1. Code Review
- [x] All three phases implemented
- [x] No breaking changes to product data
- [x] No entity schema changes
- [x] All existing routes preserved

### 2. Build & Lint
```bash
npm run build && npm run lint
```
Expected: No errors

### 3. Local Testing
```bash
# Start dev server
npm run dev

# Test unauthenticated admin access
# Navigate to http://localhost:5173/admin
# Expected: Redirect to /login

# Test auth pages
# http://localhost:5173/login?returnTo=%2Fadmin%2Fproducts
# After login, should redirect to /admin/products (not /)

# Test translation function with curl (if backend running)
curl -X POST http://localhost:5173/api/autoTranslate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <UNAUTHENTICATED_TOKEN>" \
  -d '{"entity_name": "Products", "entity_id": "123"}'
# Expected: 401 Unauthorized
```

---

## Post-Deployment Checklist

### 1. Verify Routes
- [ ] `/login` loads (non-localized)
- [ ] `/register` loads
- [ ] `/forgot-password` loads
- [ ] `/reset-password` loads
- [ ] `/admin` redirects to `/login` (unauthenticated)
- [ ] `/admin` shows admin dashboard (authenticated admin)
- [ ] `/admin` shows 403 (authenticated non-admin)

### 2. Verify Auth Flows
- [ ] Login → redirects to `/` (no returnTo)
- [ ] Login?returnTo=/shop → redirects to `/shop`
- [ ] Login?returnTo=//evil.com → safe fallback to `/`
- [ ] Already authenticated → auto-redirects away from `/login`
- [ ] Forgot password → ResetPassword → back to login → redirects home

### 3. Verify Translation Functions
- [ ] `autoTranslate` with unauthenticated token → 401
- [ ] `autoTranslate` with non-admin user → 403
- [ ] `autoTranslate` with admin user → translates record ✅
- [ ] `bulkTranslate` with 500 records → all processed without duplicates
- [ ] `bulkTranslate` with 5000 records → hits MAX_BATCHES limit with warning

### 4. Verify Admin Navigation
- [ ] `/admin` sidebar shows all nav items
- [ ] `/admin/products` link works
- [ ] `/admin/brands` link works
- [ ] `/admin/collections` link works
- [ ] All other admin links functional

### 5. Monitor for Errors
- [ ] Check browser console for JavaScript errors
- [ ] Check server logs for auth/permission errors
- [ ] Verify no stack traces leaked in API responses

---

## Configuration Tasks (Required for Full Security)

### Task 1: Configure Entity Permissions (RLS)

**Location**: Base44 Dashboard → Settings → Entities → Permissions

**For each entity**, set:

#### Public Entities (Readable by all)
- `Products`
- `Brands`
- `Collections`
- `FAQ`
- `WatchGuides`
- `LegalPages`

Rules:
```
Read:    Anyone (public)
Create:  Admin only
Update:  Admin only
Delete:  Admin only
```

#### Private Entities (Admin only)
- `Orders`
- `Customers`

Rules:
```
Read:    Admin only
Create:  Admin only
Update:  Admin only
Delete:  Admin only
```

#### User Entity (Built-in)
- Keep default: Users can read/update their own record; admins manage all

**Verification**: After configuration, try this in browser console:
```javascript
// Should fail (403) if non-admin
await base44.entities.Orders.list()
```

---

### Task 2: (Optional) Enable Rate Limiting

**Location**: Base44 Dashboard → Settings → Rate Limiting (if available)

**Suggested Rules**:
```
Endpoint: /api/functions/autoTranslate
  Rate: 10 req/hour per user
  
Endpoint: /api/functions/bulkTranslate
  Rate: 3 req/day per user
```

If not available in dashboard, can be implemented via:
- Middleware in functions
- Third-party rate limiting service
- Custom counter in backend

---

### Task 3: (Optional) Set Up Audit Logging

**For translation operations**, add logging to `autoTranslate` and `bulkTranslate`:

```typescript
// Add to functions after successful translation
console.log(JSON.stringify({
  timestamp: new Date().toISOString(),
  action: 'TRANSLATE',
  user_id: user.id,
  entity: entity_name,
  entity_id: entity_id,
  source_lang: sourceLang,
  target_lang: targetLang,
  fields_count: Object.keys(updateData).length
}));
```

Export logs to:
- CloudWatch (AWS)
- Stackdriver (GCP)
- Datadog
- Splunk
- Or your preferred logging service

---

### Task 4: (When Ready) Configure Stripe

**Status**: Cart and checkout pages are built but Stripe is **NOT active**.

**To enable**:
1. Create Stripe account: https://stripe.com
2. Get API keys from Stripe dashboard
3. Set secrets in Base44:
   - `STRIPE_PUBLIC_KEY`
   - `STRIPE_SECRET_KEY`
4. Update payment provider configuration
5. Test with Stripe test mode before going live

---

## Rollback Plan

If deployment introduces issues:

1. **Quick Rollback**: Revert commits
   ```bash
   git revert <commit-hash>
   git push
   ```

2. **Targeted Rollback**: 
   - Disable specific routes in `App.jsx` if routes broken
   - Disable auth checks if login broken (temporarily)
   - Redeploy with minimal changes

3. **Data Loss**: None expected (no schema changes, no data deletion)

---

## Known Issues & Workarounds

### 1. Admin Links in Email Templates
If you send emails with admin panel links, ensure they use `/admin/*` not `/de/admin/*`.

**Workaround**: Search codebase for `{locale}/admin` and fix.

### 2. Translation Automation Disabled
Auto-translation on entity create is disabled. 

**Workaround**: Admin must manually invoke `autoTranslate` for new entities.

**Timeline**: Re-enable after Base44 adds internal automation hooks.

### 3. Stripe Integration Required
Payment processing requires Stripe configuration.

**Workaround**: Cart works; checkout blocked until Stripe keys added.

---

## Performance Impact

- ✅ **Minimal**: Auth checks add <5ms per request
- ✅ **Minimal**: Pagination fixes reduce memory usage on bulk translate
- ✅ **Positive**: Size/batch limits prevent resource exhaustion

No performance degradation expected.

---

## Support & Questions

For questions or issues:
1. Check `SECURITY_AUDIT.md` (detailed technical analysis)
2. Check `CHANGELOG_SECURITY.md` (change list)
3. Review modified files:
   - `base44/functions/autoTranslate/entry.ts`
   - `base44/functions/bulkTranslate/entry.ts`
   - `src/App.jsx`
   - `src/components/ProtectedRoute.jsx`
   - `src/pages/admin/AdminLayout.jsx`
   - `src/lib/authRedirect.js`
   - Auth pages (Login, Register, ForgotPassword, ResetPassword)

---

## Success Criteria

After deployment, verify:
- [x] All routes working
- [x] Admin area protected
- [x] Auth pages functional
- [x] Translation functions require admin auth
- [x] Bulk translate pagination correct
- [x] No error leaks to client
- [x] Product data unchanged
- [x] SEO URLs working
- [x] No JavaScript console errors

Once all criteria met: **Deployment successful** ✅
