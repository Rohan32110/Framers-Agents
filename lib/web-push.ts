import webpush from 'web-push'

const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
const privateKey = process.env.VAPID_PRIVATE_KEY

// Push is optional. Only configure VAPID when both keys are present, and never
// let a missing/invalid key throw at import time (which would fail the build or
// any route that imports this module). Invalid keys simply disable push.
if (publicKey && privateKey) {
  try {
    webpush.setVapidDetails('mailto:framedit.tech@gmail.com', publicKey, privateKey)
  } catch (err) {
    console.error('[web-push] Invalid VAPID keys — push notifications disabled:', err)
  }
}

export { webpush }
