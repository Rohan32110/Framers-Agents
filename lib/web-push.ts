import webpush from 'web-push'

webpush.setVapidDetails(
  'mailto:framedit.tech@gmail.com',
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
)

export { webpush }
