
export interface Hazard {
  title: string;
  description: string;
}

export interface Facility {
  name: string;
  type: 'Hospital' | 'Clinic' | 'Park';
  lat: number;
  lng: number;
  distance?: string;
}

export interface LocationAnalysisResult {
  locationName: string;
  aqi: number;
  status: string;
  pollutants: { name: string; value: number }[];
  recommendation: string; // Used for "Overall Assessment" text
  hazards: Hazard[];
  facilities: Facility[];
  facilitiesPending?: boolean; // not in the places cache yet: the screen loads them with nearbyFacilities()
  locationImageUrl?: string;
  forecast?: { hour: string; val: number }[]; // next 24 h from the live forecast (Now, +6h ... +24h)
}

export interface CityHealthSnapshot {
  cityName: string;
  overallScore: number;
  highlights: string[];
  riskFactors: string[];
}
