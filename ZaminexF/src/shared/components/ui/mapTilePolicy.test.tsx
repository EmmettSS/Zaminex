// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render} from '@testing-library/react';
import {PropertyDistributionMap} from './PropertyDistributionMap';
import {PropertyMapPicker} from './PropertyMapPicker';
import {PropertyLocationMap} from '../../../features/properties/components/PropertyLocationMap';
import {PropertyLocationsMap} from '../../../features/consultants/components/PropertyLocationsMap';
afterEach(()=>{cleanup();vi.restoreAllMocks();});
const cases=[
 ['dashboard distribution',()=> <PropertyDistributionMap points={[]} colorMode="consultant" badgeLabel="آزمایشی"/>],
 ['location picker',()=> <PropertyMapPicker value={[35.7219,51.3347]} onChange={()=>undefined}/>],
 ['property detail',()=> <PropertyLocationMap latitude={35.7219} longitude={51.3347}/>],
 ['consultant properties',()=> <PropertyLocationsMap points={[]}/>],
] as const;
it.each(cases)('%s sends only the site origin for tile images despite a private document policy',(_name,element)=>{
 const meta=document.createElement('meta');meta.name='referrer';meta.content='no-referrer';document.head.append(meta);
 try {
  const {container}=render(element());
  const tiles=Array.from(container.querySelectorAll<HTMLImageElement>('img.leaflet-tile'));
  expect(tiles.length).toBeGreaterThan(0);
  for(const tile of tiles){
   // Real Leaflet-generated images, without mocking TileLayer or making network requests.
   expect(tile.referrerPolicy).toBe('strict-origin');
   expect(new URL(tile.src).origin).toBe('https://tile.openstreetmap.org');
   expect(new URL(tile.src).search).toBe('');
  }
  expect(meta.content).toBe('no-referrer');
 } finally {meta.remove();}
});
