import Image from 'next/image'
import { cn } from '@/lib/utils'

/**
 * The single brand mark. Every logo in the app renders through this component
 * so there is exactly one asset and one sizing convention.
 */
export function BrandLogo({
  size = 20,
  className,
  priority = false,
}: {
  size?: number
  className?: string
  priority?: boolean
}) {
  return (
    <Image
      src="/frameragent.png"
      alt="Framer Agent"
      width={size}
      height={size}
      priority={priority}
      className={cn('shrink-0 object-contain', className)}
      style={{ width: size, height: size }}
    />
  )
}
