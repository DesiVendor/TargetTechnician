/*
 * Shop data. Every fact here comes from a public listing (Google Maps, the
 * shop's Facebook page or Instagram), checked in December 2026. If a detail
 * changes, edit it here only: the map, cards and form all read from this file.
 */
window.TT_DATA = {
  brand: {
    name: "Target Technician Shop",
    email: "technicianshop@gmail.com",
    instagram: "https://www.instagram.com/targettechnicianshop/",
    facebook: "https://www.facebook.com/TechnicianShop/",
  },

  shops: [
    {
      id: "ile-perrot",
      name: "Île-Perrot",
      street: "115 Boul. Perrot",
      city: "L'Île-Perrot, QC J7V 3G3",
      phone: "+15144534646",
      phoneDisplay: "514-453-4646",
      lat: 45.3939766,
      lng: -73.9548781,
      rating: 4.7,
      reviews: 369,
      services: ["screen", "battery", "port", "backglass", "data", "protector", "laptop", "buysell"],
      flagship: true,
    },
    {
      id: "dorion",
      name: "Dorion",
      street: "478 Av. Saint-Charles",
      city: "Vaudreuil-Dorion, QC J7V 2N4",
      phone: "+14504556466",
      phoneDisplay: "450-455-6466",
      lat: 45.4035733,
      lng: -74.0312558,
      labelSide: "left", // keeps its map label clear of Île-Perrot's
      rating: 5.0,
      reviews: 98,
      services: ["screen", "battery", "port", "backglass", "data", "protector", "buysell"],
    },
    {
      id: "valleyfield",
      name: "Valleyfield",
      street: "955-A Boul. Monseigneur-Langlois",
      city: "Salaberry-de-Valleyfield, QC J6S 1B8",
      phone: "+15147815080",
      phoneDisplay: "514-781-5080",
      lat: 45.2686344,
      lng: -74.1400454,
      rating: 4.8,
      reviews: 63,
      services: ["screen", "battery", "port", "data", "laptop"],
    },
  ],

  /* Short excerpts of real public reviews, with the reviewer's first name and
     last initial as shown publicly, and where each was posted. */
  reviews: [
    {
      shop: "ile-perrot",
      author: "Meghan",
      source: "Google",
      text: "…my phone was like new and they gave me a screen protector and it wasn’t expensive. Would 100% recommend this place.",
    },
    {
      shop: "dorion",
      author: "Christopher M.",
      source: "Google",
      text: "Had my back glass broken on my phone and they fixed it within a reasonable time at a great price.",
    },
    {
      shop: "valleyfield",
      author: "Karima V.",
      source: "Google",
      text: "They fixed my MacBook charging port in less than 48h. Super happy with the repair and the service!",
    },
    {
      shop: "ile-perrot",
      author: "Donna B.",
      source: "Facebook",
      text: "A car ran over my cell phone… The owner was very helpful, honest and pleasant and was able to recover my cherished photos. All done for a fair price within 24 hours.",
    },
    {
      shop: "dorion",
      author: "Ben S.",
      source: "Google",
      text: "Fixed my phone in less than 15 minutes, excellent service!",
    },
    {
      shop: "valleyfield",
      author: "Vchan",
      source: "Google",
      text: "Very helpful, honest about prices and solutions, took the time to explain things to me, and got both of my devices fixed up quickly.",
    },
  ],
};
