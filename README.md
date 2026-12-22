# ZEYA SKINCARE — Luxury Skincare Website

An editorial, multi-page luxury skincare website for **ZEYA SKINCARE**, inspired by apothecary minimalism, clinical biotechnology, and animated 3D skin barrier visualization.

## Visual & Design System

- **Primary Background:** `#F5F0E8` (Warm Ivory)
- **Secondary Background:** `#EAE1D5` (Warm Sand)
- **Cream Surface:** `#FFFDF8`
- **Primary Text:** `#29251F`
- **Secondary Text:** `#777066`
- **Accent:** `#A58B70`
- **Border:** `#DCD2C5`
- **Typography:** `Cormorant Garamond` (headings) and `Inter` (body & navigation)

## Project Structure

```text
/zeya-skincare
├── index.html          # Home page (Hero + 3D Three.js skin cross-section + 7 editorial sections)
├── about.html          # Editorial About page (Story, Mission & Vision, Philosophy, Sourcing, Leadership)
├── services.html       # Six diagnostic & barrier care services + CTA
├── contact.html        # Minimal contact page with accessible client-side form validation
├── account.html        # Client portal: encrypted registration, login, and profile session view
├── server.js           # Node.js HTTP + SQLite auth server (scrypt hashing & HttpOnly sessions)
├── package.json        # Scripts (`npm start`, `npm test`)
├── css/
│   ├── style.css       # Core design system, typography, layouts, 3D skin container & footer
│   └── responsive.css  # Responsive rules for Desktop (1201px+), Laptop, Tablet, and Mobile (320px–480px)
├── js/
│   ├── main.js         # Header scroll state, mobile drawer, smooth scroll, newsletter validation
│   ├── skin3d.js       # Three.js interactive 3D organic skin layers & floating bio-peptide droplets
│   ├── animations.js   # GSAP + ScrollTrigger entrance, float, reveal & parallax animations
│   ├── validation.js   # Accessible contact form validation & service pre-fill support
│   └── auth.js         # Client-side auth state sync, sign in, registration & profile updates
├── tests/
│   └── auth.test.js    # Automated end-to-end authentication & session security tests
├── images/             # Cohesive editorial skincare photography assets
└── README.md
```

## Key Features

- **Interactive 3D Skin Cross-Section (`js/skin3d.js`):** Built with Three.js (`InstancedMesh` organic cellular spheres across Stratum Corneum, Epidermis, Dermis, and Bio-Peptide layers) with soft peach/pink tones, pointer parallax, off-screen `IntersectionObserver` pausing, and a CSS 3D layered backdrop.
- **GSAP & ScrollTrigger Motion (`js/animations.js`):** Floating hero bottle, staggered editorial card reveals, subtle image parallax, and automatic respect for `prefers-reduced-motion: reduce`.
- **Responsive Architecture (`css/responsive.css`):** Zero horizontal overflow across 320px–480px (mobile), 481px–768px (tablet), 769px–1200px (laptop), and 1201px+ (desktop).
- **Accessible Forms (`js/validation.js`, `js/main.js`):** Live and submit-time validation with ARIA attributes (`aria-invalid`, `role="alert"`, `aria-live="polite"`) and honest client-side preview feedback without claiming an external mail server is connected.
- **Authentication System (`server.js`, `account.html`, `js/auth.js`):**
  - Password encryption via Node `crypto.scrypt` (`N=16384, r=8, p=1`, unique 16-byte salt per user, `timingSafeEqual` verification).
  - Persistent SQLite storage (`node:sqlite`) for `users` and SHA-256 hashed `sessions`.
  - `HttpOnly; SameSite=Lax` session cookies with 7-day expiry, rotation on login, and `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, and protected `PATCH /api/auth/profile` endpoints.

## Local Development

Run the full-stack server (serves both the static pages and `/api/auth/*` endpoints) using Node.js 22.5+:

```bash
npm start
```
Then open `http://127.0.0.1:3000` (and `http://127.0.0.1:3000/account.html` for registration/login).

To run the automated authentication & session tests:
```bash
npm test
```

## Deployment

### GitHub Pages
1. Push the repository contents (`index.html`, `about.html`, `services.html`, `contact.html`, `css/`, `js/`, `images/`, `README.md`) to a GitHub repository.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)`, and click **Save**.
4. Your site will be published at `https://<username>.github.io/<repository>/`.

### Netlify
1. Log in to [Netlify](https://www.netlify.com/) and choose **Add new site → Import an existing project** (or drag-and-drop the project folder into **Netlify Drop**).
2. Leave the **Build command** blank (static HTML/CSS/JS) and set the **Publish directory** to `.` (root).
3. Click **Deploy site**.
