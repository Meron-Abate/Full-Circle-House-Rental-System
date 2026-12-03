/** Initial amenity catalog. Keys are stable identifiers used by the API; names and categories may change. */
export const AMENITY_CATALOG: { key: string; name: string; category: string }[] = [
  { key: 'parking', name: 'Parking space', category: 'Access' },
  { key: 'gated-compound', name: 'Gated compound', category: 'Security' },
  { key: 'security-guard', name: 'Security guard', category: 'Security' },
  { key: 'cctv', name: 'CCTV', category: 'Security' },
  { key: 'generator', name: 'Backup generator', category: 'Utilities' },
  { key: 'water-tank', name: 'Water storage tank', category: 'Utilities' },
  { key: 'solar-water-heater', name: 'Solar water heater', category: 'Utilities' },
  { key: 'air-conditioning', name: 'Air conditioning', category: 'Comfort' },
  { key: 'balcony', name: 'Balcony', category: 'Comfort' },
  { key: 'garden', name: 'Garden', category: 'Outdoor' },
  { key: 'elevator', name: 'Elevator', category: 'Building' },
  { key: 'kitchen-appliances', name: 'Kitchen appliances', category: 'Kitchen' },
  { key: 'internet-ready', name: 'Internet ready', category: 'Connectivity' },
  { key: 'servant-quarter', name: 'Servant quarter', category: 'Building' },
];
