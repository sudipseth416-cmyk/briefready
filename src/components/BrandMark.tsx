// The BriefReady logo. Replace public/images/logo.png to change it everywhere.
export default function BrandMark({ size = 32 }: { size?: number }) {
  return <img src="/images/logo.png" alt="" width={size} height={size} draggable={false} style={{ display: 'block', flex: 'none', borderRadius: size * 0.22 }} />
}
