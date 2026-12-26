// The residents of Momiji-chō. Each has a silhouette, a way of walking and something on their head worth stealing.
// gait: stride length, bounce, sway, arms, lift, lean.
export const LOOKS = {
  farmer: {
    skin: '#d3a079', shirt: '#a9b9bd', pants: '#66727c', sock: '#66727c', shoe: '#5a5548', boots: true, hair: '#4b443d',
    hat: 'kasa', brows: '#4b443d', stubble: true, neckTowel: '#ece5d3', scale: 1.02, wide: 1.06, belly: 0.02, sleeve: 0.62, nose: 1.15,
    gait: { stride: 0.95, sway: 1.5, bounce: 1.1, arms: 1.1, toe: 0.4 },
  },
  priest: {
    skin: '#e6bf9d', shirt: '#f1ede2', shirt2: '#f1ede2', pants: '#7fa9ad', shoe: '#efe9dc', hair: '#3b3733', robe: '#7fa9ad', robeHem: '#74999d', sash: '#f1ede2',
    hat: 'eboshi', brows: '#3b3733', scale: 1.06, wide: 0.94, sleeve: 0.95, armR: 0.078, nose: 1.25, hem: 0.08, hemR: 0.25,
    gait: { stride: 0.72, sway: 0.5, bounce: 0.6, arms: 0.6 },
  },
  fishmonger: {
    skin: '#dba683', shirt: '#e9e4d8', pants: '#56616c', shoe: '#e7e2d3', boots: true, tallBoots: true, hair: '#35302c',
    hat: 'hachimaki', apron: '#4d7f97', apronTopT: 0.78, brows: '#35302c', scale: 1.04, wide: 1.26, belly: 0.07, shoulder: 0.235, armR: 0.07, sleeve: 0.34, nose: 1.4, chin: 1.2,
    gait: { stride: 1.05, sway: 2.0, bounce: 1.4, arms: 1.35 },
  },
  dango: {
    skin: '#ecc3a3', shirt: '#cc8f95', shirt2: '#cc8f95', pants: '#b87880', shoe: '#7d5b46', hair: '#4a3a33', robe: '#c07f87', robeHem: '#a96a73', sash: '#e8c98c',
    hat: 'kerchief', apron: '#f3ecdc', apronTopT: 0.42, apronDrop: 0.32, bun: true, brows: '#4a3a33', scale: 0.94, wide: 1.0, sleeve: 0.7, armR: 0.066, nose: 0.8, hem: 0.1, hemR: 0.21, cheeks: '#dd9c8b',
    gait: { stride: 0.7, sway: 1.3, bounce: 1.1, arms: 0.8 },
  },
  grandpa: {
    skin: '#e0b592', shirt: '#8fa0ba', shirt2: '#8fa0ba', pants: '#8fa0ba', sock: '#e0b592', trouser: 0, shoe: '#8a6547', hair: '#eceae4', robe: '#8fa0ba', robeHem: '#7a8ba6', sash: '#4f5d78',
    hat: 'towelHat', bald: true, moustache: '#f0eee8', brows: '#f0eee8', scale: 0.95, wide: 0.92, hunch: 0.2, sleeve: 0.6, nose: 1.45, hem: 0.3, hemR: 0.2, legR: 0.062,
    gait: { stride: 0.55, sway: 0.9, bounce: 0.6, arms: 0.5, lift: 0.7 },
  },
  grandma: {
    skin: '#e6bd9c', shirt: '#f0e9da', shirt2: '#f0e9da', pants: '#84957c', shoe: '#8a6547', hair: '#c9c6bf', robe: '#84957c', robeHem: '#728369', sash: '#f0e9da',
    hat: 'glasses', apron: '#f0e9da', apronTopT: 0.4, apronDrop: 0.3, bun: true, brows: '#c9c6bf', scale: 0.87, wide: 1.06, belly: 0.03, hunch: 0.3, sleeve: 0.8, armR: 0.07, nose: 1.0, hem: 0.12, hemR: 0.22, cheeks: '#dba08a',
    gait: { stride: 0.5, sway: 1.8, bounce: 0.8, arms: 0.7, lift: 0.8 },
  },
  salary: {
    skin: '#e8c09f', shirt: '#59657d', pants: '#59657d', shoe: '#3a3533', hair: '#38322f', suit: true, tie: '#b9564a', bald: true, fringe: '#6b625b',
    hat: 'wig', brows: '#38322f', scale: 1.0, wide: 0.96, sleeve: 0.9, cuffShirt: true, nose: 1.0,
    gait: { stride: 0.95, sway: 0.5, bounce: 0.9, arms: 0.9 },
  },
  officer: {
    skin: '#dcae8b', shirt: '#87a0bf', pants: '#46536c', shoe: '#33302f', hair: '#38322f', belt: true, tie: '#33405a', badge: true,
    hat: 'policeCap', brows: '#38322f', scale: 1.06, wide: 1.02, belly: 0.035, sleeve: 0.45, nose: 1.1, chin: 1.15,
    gait: { stride: 1.0, sway: 0.7, bounce: 1.3, arms: 1.5, lift: 1.35 },
  },
  driver: {
    skin: '#e2b592', shirt: '#7f9a86', pants: '#55685c', shoe: '#33302f', hair: '#6b625b', tie: '#3f5547', gloves: '#f1ede2',
    hat: 'driverCap', brows: '#6b625b', moustache: '#6b625b', scale: 0.98, wide: 1.15, belly: 0.06, sleeve: 0.88, nose: 1.2,
    gait: { stride: 0.85, sway: 1.2, bounce: 1.0, arms: 1.1 },
  },
  tourist: {
    skin: '#eec0a4', shirt: '#dda94f', shirt2: '#dda94f', pants: '#b7a98a', trouser: 0.42, sock: '#f3efe4', shoe: '#8a7a68', hair: '#b98a56',
    hat: 'sunhat', brows: '#a87a48', scale: 1.1, wide: 1.18, belly: 0.075, sleeve: 0.4, nose: 1.5, cheeks: '#e09a86', chin: 1.1,
    gait: { stride: 0.9, sway: 1.4, bounce: 1.2, arms: 1.0, toe: 0.5 },
  },
  shopper: {
    skin: '#e9c2a2', shirt: '#7f8fae', shirt2: '#7f8fae', pants: '#6b5f7a', shoe: '#5b4a48', hair: '#6a4a3c', robe: '#6b7a9a', robeHem: '#5d6b88', sash: '#e9d9b8',
    hat: 'sunbonnet', bun: true, brows: '#6a4a3c', scale: 0.93, wide: 1.08, belly: 0.02, sleeve: 0.84, armR: 0.063, nose: 0.9, hem: 0.26, hemR: 0.21, cheeks: '#dd9c8b',
    gait: { stride: 0.68, sway: 1.5, bounce: 1.0, arms: 0.7 },
  },
};
