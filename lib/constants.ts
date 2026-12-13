// Reference lists used by the forms.

export const STATES = [
  "Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa",
  "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka",
  "Kerala", "Madhya Pradesh", "Maharashtra", "Odisha", "Punjab",
  "Rajasthan", "Tamil Nadu", "Telangana", "Uttar Pradesh", "Uttarakhand",
  "West Bengal",
];

/** First two digits of a GSTIN -> state name (only the states in STATES). */
export const GST_STATE_CODES: Record<string, string> = {
  "05": "Uttarakhand", "02": "Himachal Pradesh", "03": "Punjab", "06": "Haryana",
  "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar",
  "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha",
  "22": "Chhattisgarh", "23": "Madhya Pradesh", "24": "Gujarat",
  "27": "Maharashtra", "29": "Karnataka", "30": "Goa", "32": "Kerala",
  "33": "Tamil Nadu", "36": "Telangana", "37": "Andhra Pradesh",
};

export const UNITS = ["Nos", "Kg", "Gram", "Litre", "Metre", "Box", "Pack", "Dozen", "Set", "Pair", "Ton", "Sq ft"];

export const GST_RATES = [0, 5, 12, 18, 28];
export const PAYMENT_TERMS = [0, 7, 15, 30, 45, 60];
