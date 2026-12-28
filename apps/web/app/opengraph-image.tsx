import { ImageResponse } from 'next/og';

export const alt = 'CODEPULSE developer intelligence platform';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '68px 76px',
          background: '#0b1422',
          color: '#e8eef6',
          fontFamily: 'Arial, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 29, fontWeight: 700, letterSpacing: -1 }}>
          <div style={{ width: 14, height: 14, background: '#8fb7aa', transform: 'rotate(45deg)' }} />
          <span>CODE<span style={{ color: '#8fb7aa' }}>PULSE</span></span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22, maxWidth: 860 }}>
          <div style={{ color: '#8fb7aa', fontSize: 17, fontWeight: 700, letterSpacing: 4 }}>DEVELOPER INTELLIGENCE PLATFORM</div>
          <div style={{ display: 'flex', flexDirection: 'column', fontSize: 68, lineHeight: 1.08, fontWeight: 700, letterSpacing: -3 }}> <span>See the work.</span><span>Understand the flow.</span></div>
          <div style={{ color: '#aab7c8', fontSize: 25, lineHeight: 1.5 }}>GitHub activity, collaboration signals, work queues, and transparent source indicators.</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 9, height: 72, borderBottom: '1px solid #34445a', paddingBottom: 1 }}>
          {[24, 38, 31, 57, 45, 68, 52, 76, 61, 49, 70, 58, 84, 65, 91, 72, 55, 78, 63, 88].map((height, index) => (
            <div key={index} style={{ flex: 1, height: `${height}%`, background: index % 4 === 0 ? '#8fb7aa' : '#456b68' }} />
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#8293a9', fontSize: 16 }}>
          <span>Evidence over assumptions</span>
          <span>codepulse-aold.vercel.app</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
