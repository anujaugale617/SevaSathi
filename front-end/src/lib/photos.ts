/** Openly licensed photos from Wikimedia Commons. The licences require the credits shown on /credits. */
export const PHOTOS = {
  "farmer-bullocks": {
    "focus": "50% 30%",
    "title": "Indian farmer standing with two bullocks in an agricultural field in a village in Raichur, Karnataka",
    "author": "Nanditha Gogate, WELL Labs",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Indian_farmer_standing_with_two_bullocks_in_an_agricultural_field_in_a_village_in_Raichur,_Karnataka.jpg"
  },
  "elder-man": {
    "focus": "50% 25%",
    "title": "Elderly man in traditional turban and shawl in rural India",
    "author": "The open draft",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Elderly_man_in_traditional_turban_and_shawl_in_rural_India.jpg"
  },
  "mother-son": {
    "focus": "55% 30%",
    "title": "Baby and Mother Eating Tender Coconut",
    "author": "S.Elaiyaraja",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Baby_and_Mother_Eating_Tender_Coconut.jpg"
  },
  "mother-baby": {
    "focus": "60% 40%",
    "title": "Mother and Child - New Delhi - India (12770541934)",
    "author": "Adam Jones from Kelowna, BC, Canada",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
    "page": "https://commons.wikimedia.org/wiki/File:Mother_and_Child_-_New_Delhi_-_India_(12770541934).jpg"
  },
  "elder-woman": {
    "focus": "40% 30%",
    "title": "Elderly Woman in Traditional Sari – Varanasi, India",
    "author": "SkandalicznyOrzeszek",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Elderly_Woman_in_Traditional_Sari_%E2%80%93_Varanasi,_India.jpg"
  },
  "vendor-man": {
    "focus": "75% 50%",
    "title": "Vegetable vendor in the streets of Hyderabad",
    "author": "Apoorva Jinka",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
    "page": "https://commons.wikimedia.org/wiki/File:Vegetable_vendor_in_the_streets_of_Hyderabad.jpg"
  },
  "vendor-woman": {
    "focus": "50% 30%",
    "title": "Goa, India. A vegetable vendor in the market 01",
    "author": "Fredericknoronha",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Goa,_India._A_vegetable_vendor_in_the_market_01.jpg"
  },
  "tricycle": {
    "focus": "50% 20%",
    "title": "Man in Wheelchair - Hastings Road - Allahabad - Uttar Pradesh - India (12566778265)",
    "author": "Adam Jones from Kelowna, BC, Canada",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
    "page": "https://commons.wikimedia.org/wiki/File:Man_in_Wheelchair_-_Hastings_Road_-_Allahabad_-_Uttar_Pradesh_-_India_(12566778265).jpg"
  },
  "sowing": {
    "focus": "35% 25%",
    "title": "Farmer sowing rice in Western Ghat Maharashtra",
    "author": "Phadke09",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Farmer_sowing_rice_in_Western_Ghat_Maharashtra.jpg"
  },
  "cotton": {
    "focus": "40% 30%",
    "title": "Woman picking cotton in Raichur, Karnataka",
    "author": "Nanditha Gogate, WELL Labs",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Woman_picking_cotton_in_Raichur,_Karnataka.jpg"
  },
  "harvest": {
    "focus": "70% 40%",
    "title": "Farmer manually harvesting rice in Raichur, Karnataka",
    "author": "Nanditha Gogate, WELL Labs",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Farmer_manually_harvesting_rice_in_Raichur,_Karnataka.jpg"
  },
  "school-walk": {
    "focus": "50% 40%",
    "title": "School Girls in India",
    "author": "Sandra Cohen-Rose and Colin Rose",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
    "page": "https://commons.wikimedia.org/wiki/File:School_Girls_in_India.jpg"
  },
  "study-group": {
    "focus": "50% 50%",
    "title": "Girls from backward population attending out-of-school coaching",
    "author": "Shreeja India",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Girls_from_backward_population_attending_out-of-school_coaching.jpg"
  }
} as const;

export type PhotoId = keyof typeof PHOTOS;

export const SCHEME_PHOTO: Record<string, PhotoId> = {
  "pm-kisan": "farmer-bullocks",
  pmfby: "harvest",
  pmmvy: "mother-son",
  "pmuy-2": "vendor-woman",
  ssy: "mother-baby",
  nmmss: "school-walk",
  "pmkvy-4": "study-group",
  "pm-sym": "cotton",
  "e-shram": "sowing",
  "pm-svanidhi": "vendor-man",
  ignoaps: "elder-man",
  "ab-pmjay-vay-vandana": "elder-woman",
  igndps: "tricycle",
  adip: "tricycle",
  "mh-ladki-bahin": "vendor-woman",
  "mh-ebc-fee": "study-group",
  "mh-pdm-hostel": "study-group",
  "mh-post-matric-sc": "study-group",
  "mh-post-matric-obc": "school-walk",
  "mh-sanjay-gandhi": "tricycle",
  "mh-shravanbal": "elder-woman",
  "mh-namo-shetkari": "farmer-bullocks",
  "mh-lek-ladki": "mother-baby",
  "mh-mjpjay": "mother-son",
};
