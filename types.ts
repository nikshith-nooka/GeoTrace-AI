/** A named point on the map. */
export interface Place { name: string; lat: number; lng: number }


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
  km?: number; // the same distance as a number, for the person's chosen unit
}

export interface LocationAnalysisResult {
  locationName: string;
  aqi: number;
  status: string;
  pollutants: { name: string; value: number | null }[]; // null when the data is probably missing (aqi.modelGap)
  recommendation: string; // Used for "Overall Assessment" text
  hazards: Hazard[];
  facilities: Facility[];
  facilitiesPending?: boolean; // not in the places cache yet: the screen loads them with nearbyFacilities()
  locationImageUrl?: string;
  forecast?: { hour: string; val: number }[]; // next 24 h from the live forecast (Now, +6h ... +24h)
  hourly?: { time: string; aqi: number }[]; // every hour from now for the next 24 h (local times)
  updated?: string; // local time of the reading, from the data source
  dataGap?: boolean; // the model returned exactly 0 for every main pollutant (missing data, not clean air)
  fetchedAt?: number; // when the answer was fetched (ms since 1970)
  stale?: boolean; // an older saved answer, shown because the live service could not be reached
}

export interface CityHealthSnapshot {
  cityName: string;
  overallScore: number;
  highlights: string[];
  riskFactors: string[];
}
