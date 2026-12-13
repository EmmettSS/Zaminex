/** WGS84 inverse Transverse Mercator (Snyder, USGS PP 1395, equations 3-26 / 8-17–8-18).
 * UTM metres, explicit zone and hemisphere. Returns [latitude, longitude] in degrees.
 */
function decimal(value: string): number {
  const normalized = value.trim().replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776)).replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632)).replace(/٫/g, '.');
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) throw new Error('مختصات و زون را با عدد معتبر وارد کنید.');
  return Number(normalized);
}
export function utmToLatLng(x: string, y: string, zoneText: string, hemisphere: 'N' | 'S'): [number, number] {
  const easting=decimal(x), northing=decimal(y), zone=decimal(zoneText);
  if (!Number.isInteger(zone) || zone < 1 || zone > 60) throw new Error('زون UTM باید عدد صحیح بین ۱ تا ۶۰ باشد.');
  if (easting < 100000 || easting > 900000 || northing < 0 || northing > 10000000) throw new Error('مختصات UTM خارج از محدوده معتبر است؛ X و Y را بر حسب متر وارد کنید.');
  if (hemisphere !== 'N' && hemisphere !== 'S') throw new Error('نیم‌کره معتبر نیست.');
  const a=6378137, f=1/298.257223563, e2=f*(2-f), ep2=e2/(1-e2), k=0.9996;
  const m=(northing-(hemisphere === 'S' ? 10000000 : 0))/k;
  const mu=m/(a*(1-e2/4-3*e2**2/64-5*e2**3/256));
  const e1=(1-Math.sqrt(1-e2))/(1+Math.sqrt(1-e2));
  const phi=mu+(3*e1/2-27*e1**3/32)*Math.sin(2*mu)+(21*e1**2/16-55*e1**4/32)*Math.sin(4*mu)+(151*e1**3/96)*Math.sin(6*mu)+(1097*e1**4/512)*Math.sin(8*mu);
  const sin=Math.sin(phi), cos=Math.cos(phi), tan=Math.tan(phi);
  const n=a/Math.sqrt(1-e2*sin*sin), r=a*(1-e2)/(1-e2*sin*sin)**1.5;
  const t=tan*tan, c=ep2*cos*cos, d=(easting-500000)/(n*k);
  const lat=(phi-(n*tan/r)*(d*d/2-(5+3*t+10*c-4*c*c-9*ep2)*d**4/24+(61+90*t+298*c+45*t*t-252*ep2-3*c*c)*d**6/720))*180/Math.PI;
  const lng=(zone*6-183)+(d-(1+2*t+c)*d**3/6+(5-2*c+28*t-3*c*c+8*ep2+24*t*t)*d**5/120)/cos*180/Math.PI;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -80 || lat > 84 || lng < -180 || lng > 180 || (hemisphere === 'N' && lat < 0) || (hemisphere === 'S' && lat > 0)) throw new Error('این مختصات در محدوده معتبر UTM نیست؛ زون و نیم‌کره را بررسی کنید.');
  return [Number(lat.toFixed(6)), Number(lng.toFixed(6))];
}
