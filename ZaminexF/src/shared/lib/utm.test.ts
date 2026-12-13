// Reference projected values independently generated using WGS84 forward TM series, not the inverse under test.
import { describe, expect, it } from 'vitest';
import { utmToLatLng } from './utm';
describe('WGS84 UTM conversion',()=>{
 it('converts the zone 39 central meridian at the equator',()=>{
  const [lat,lng]=utmToLatLng('۵۰۰۰۰۰','۰','۳۹','N');
  expect(lat).toBeCloseTo(0,6);expect(lng).toBeCloseTo(51,6);
 });
 it('converts a northern off-meridian reference point',()=>{
  const [lat,lng]=utmToLatLng('448252.001','5411954.910','31','N');
  expect(lat).toBeCloseTo(48.8584,5);expect(lng).toBeCloseTo(2.2945,5);
 });
 it('handles southern false northing',()=>{
  const [lat,lng]=utmToLatLng('334368.634','6250948.345','56','S');
  expect(lat).toBeCloseTo(-33.8688,5);expect(lng).toBeCloseTo(151.2093,5);
 });
 it('converts Iranian points in different zones',()=>{
  const tehran=utmToLatLng('۵۳۵۱۹۶٫۷۸۲','۳۹۴۹۵۴۶٫۷۸۹','۳۹','N');
  expect(tehran[0]).toBeCloseTo(35.6892,5);expect(tehran[1]).toBeCloseTo(51.389,5);
  const south=utmToLatLng('430671.645','3008780.986','40','N');
  expect(south[0]).toBeCloseTo(27.2,5);expect(south[1]).toBeCloseTo(56.3,5);
 });
 it.each([['','1','39'],['500000','NaN','39'],['500000','1','0'],['500000','1','61'],['500000','1','39.5'],['1e6','1','39'],['50000','1','39'],['500000','10000001','39']])('rejects malformed/out-of-range inputs %s/%s/%s',(x,y,z)=>expect(()=>utmToLatLng(x,y,z,'N')).toThrow());
});
