'use strict';
// Shared path artwork for the WeChat and web canvases. Draw in a 64-unit square.
// Each object has a silhouette, lit facets and engraved strokes. Multiple parts
// can be posed independently (e.g. a shock over a racket, or two crossed blades).
const inks = {
  fire:['#ffed94','#ff8143','#b62e29'], red:['#ffcccc','#ff6263','#a32044'],
  ice:['#e3fbff','#71d6ff','#2463b0'], sea:['#c4ffff','#44dbc5','#107570'],
  jade:['#efffbc','#97e576','#248363'], violet:['#f4e6ff','#bd8fff','#6338bb'],
  sun:['#fff7c8','#ffd169','#b75e16'], steel:['#ffffff','#afcce0','#436189'],
  rose:['#fff0f6','#f49cc6','#a84187']
};
const shapes = {
  // Sports equipment
  cuff:['M9 16 L37 5 56 40 26 58 9 16Z','M14 20 L36 11 44 28 23 38Z M25 43 L47 33 51 39 28 52Z','M18 25 L40 15 M21 31 L43 21 M30 20 L37 33'],
  fist:['M14 53 L9 32 6 15 14 11 19 15 20 9 28 7 33 12 36 8 44 10 47 17 54 16 59 22 53 42 44 55Z','M15 34 L26 23 43 24 42 33 32 34 26 42 15 42Z M18 47 L47 46 43 55 20 55Z','M19 15 L22 23 M33 12 L33 20 M47 17 L46 23 M34 34 L40 41'],
  boot:['M8 10 L30 8 34 27 Q38 34 56 39 L60 46 Q61 52 53 53 L6 53 5 40 10 32Z','M6 42 Q29 49 58 42 L59 48 Q45 53 6 49Z M12 16 L28 14 30 22 13 24Z','M28 28 L36 25 M32 33 L40 29 M38 37 L45 33 M11 29 L18 37 25 34'],
  sole:['M12 52 Q4 37 16 27 L31 9 Q44 -2 55 12 Q65 26 42 35 L31 41 Q22 62 12 52Z','M33 12 Q48 2 54 18 L43 26 25 23Z M14 34 L29 41 Q20 58 13 47Z','M25 25 L40 31 M20 29 L34 36 M38 13 L46 16'],
  racket:['M7 51 L21 37 C8 19 36 -4 52 9 C69 26 44 55 27 43 L14 58 7 58Z','M24 34 C13 20 39 2 50 12 C63 25 37 49 24 34Z M7 52 L17 42 23 48 13 58Z','M22 23 L36 39 M28 15 L48 35 M36 10 L54 28 M23 32 L44 11 M29 38 L52 15 M39 40 L55 24'],
  grip:['M8 52 L34 24 41 25 52 9 57 14 42 30 43 37 17 61Z','M10 44 L28 25 43 39 26 54Z M37 25 L53 9 56 12 40 28Z','M12 41 L30 48 M18 34 L36 42 M25 28 L41 36'],
  net:['M7 10 L57 10 57 48 7 48Z','M6 8 L58 8 58 16 6 16Z','M8 16 L8 57 M56 16 L56 57 M18 16 L18 47 M27 16 L27 47 M37 16 L37 47 M46 16 L46 47 M7 26 L57 26 M7 37 L57 37'],
  shuttle:['M7 47 Q5 41 12 35 L39 5 49 6 59 17 57 27 27 54 Q14 65 7 47Z','M17 33 L40 5 45 7 28 33 54 12 58 20 32 42 58 24 56 30 30 47Z M7 46 L13 39 24 51 Q13 63 7 46Z','M13 35 L28 51 M19 30 L34 46 M27 36 L50 10'],
  feather:['M7 59 L16 39 Q13 15 56 4 L50 22 38 27 48 27 Q39 46 19 46Z','M18 39 Q22 20 51 9 L24 38Z','M7 58 L42 20 M26 37 L37 34 M32 30 L32 21'],
  ball:['M8 30 C8 -2 56 -2 56 30 C56 62 8 62 8 30Z','M10 25 Q35 28 48 13 Q25 -3 10 25Z','M10 27 Q44 32 55 21 M10 33 Q37 40 55 26'],
  coil:['M12 10 Q28 4 48 9 Q62 14 48 21 L19 31 48 38 Q62 44 48 51 L13 58 9 51 36 44 12 38 Q2 33 11 26 L38 15 14 17Z','M9 23 L46 9 54 12 14 29Z M12 50 L51 37 55 43 13 57Z','M14 16 L44 20 M12 31 L49 26 M12 45 L47 40'],
  bell:['M27 9 Q32 0 37 9 Q48 12 49 27 Q49 39 57 44 L56 49 8 49 7 44 Q15 39 15 27 Q16 12 27 9Z M24 51 Q32 65 40 51Z','M10 42 L54 42 56 48 8 48Z M22 20 Q27 11 33 15 Q25 21 24 31 L20 31Z','M13 37 L51 37 M24 10 L40 10'],
  drum:['M7 18 Q32 0 57 18 L54 46 Q32 61 10 46Z','M7 18 Q32 1 57 18 Q32 32 7 18Z M10 43 Q32 56 54 43 L54 48 Q32 62 10 48Z','M11 24 L20 44 28 28 37 46 45 28 52 42 M16 4 L32 18 M51 5 L35 17'],
  mallet:['M6 52 L32 25 23 16 36 4 61 30 48 44 38 34 13 60Z','M22 17 L28 11 54 37 48 43Z M6 52 L21 37 28 45 13 59Z','M34 8 L56 30 M36 21 L46 31 M15 46 L20 51'],
  hook:['M27 12 C27 2 42 2 42 12 Q42 18 38 20 L38 41 C38 57 54 42 50 34 L43 36 55 19 Q67 53 45 57 Q27 60 27 41Z','M31 22 L38 22 38 39 32 43Z M34 9 Q43 13 34 16 Q28 14 34 9Z','M26 24 L40 24 M26 30 L40 30'],
  guard:['M6 11 Q21 14 32 4 Q43 14 58 11 L55 36 Q50 52 32 60 Q14 52 9 36Z','M14 18 L32 11 32 51 Q17 41 16 30Z M32 27 L50 18 47 33 32 43Z','M12 17 Q26 15 32 10 Q40 16 52 17 M32 11 L32 51'],
  bow:['M7 9 Q49 3 55 55 L45 45 Q40 21 18 19Z M7 51 L43 16 42 9 57 7 54 22 47 21 12 57Z','M43 9 L57 7 44 20Z M10 45 L19 39 21 46 16 56 6 58Z','M7 9 L10 51 55 55 M32 14 L49 30'],
  sword:['M7 51 L20 38 13 29 19 26 26 30 48 6 59 4 57 15 34 39 37 45 33 52 25 44 13 58Z','M27 31 L56 6 31 36Z M11 28 L16 25 38 46 34 51Z','M32 36 L55 12 M12 48 L18 53'],
  weight:['M24 22 C7 -2 58 -2 40 22 L51 23 60 54 4 54 13 23Z','M29 20 Q21 8 32 9 Q44 9 35 20Z M17 28 L30 28 25 48 10 48Z','M8 49 L56 49 M31 32 L42 32 36 42'],
  target:['M5 32 C5 -3 59 -3 59 32 C59 67 5 67 5 32Z','M15 32 C15 9 49 9 49 32 C49 55 15 55 15 32Z M26 32 C26 24 38 24 38 32 C38 40 26 40 26 32Z','M32 1 L32 17 M32 47 L32 63 M1 32 L17 32 M47 32 L63 32'],
  // Magic and movement
  bolt:['M35 4 L53 4 37 24 55 24 15 61 24 37 7 37Z','M36 6 L45 6 21 31 30 31 19 51 42 28 27 29Z','M13 33 L27 33 M33 27 L48 27'],
  flame:['M28 59 Q3 55 8 27 Q17 39 20 24 L29 4 Q44 8 42 29 Q52 26 52 17 Q68 46 41 58Z','M29 56 Q16 48 25 33 L28 41 Q36 33 34 20 Q53 48 35 56Z','M13 38 Q13 46 19 50 M50 33 L55 28'],
  wave:['M4 49 C17 47 9 13 35 8 Q55 5 60 25 Q48 13 41 28 L48 27 Q35 49 60 49 Q32 62 4 49Z','M6 48 C26 41 14 9 46 12 Q30 13 29 32 Q26 45 6 48Z M32 41 Q43 55 58 48 Q42 50 41 39Z','M11 51 Q26 50 32 35 M35 20 Q44 10 53 18'],
  wind:['M4 21 L37 21 Q50 20 43 13 Q39 10 33 17 Q40 -2 53 10 Q64 26 38 28 L4 28Z M8 34 L45 34 Q64 35 54 51 Q45 62 34 46 Q48 53 47 42 L8 41Z','M6 24 L46 24 38 28 6 28Z M13 35 L49 35 54 40 12 38Z','M16 14 L27 14 M19 48 L29 48'],
  cloud:['M16 48 C1 47 1 23 16 24 C17 4 44 0 48 23 C64 24 64 46 49 48Z','M11 36 Q8 28 21 27 Q24 10 40 16 Q29 19 30 31 Q15 29 11 36Z','M38 32 Q46 29 47 22 M10 43 L42 43'],
  drop:['M32 3 C23 17 8 26 12 43 C17 65 48 65 52 42 C54 27 41 17 32 3Z','M30 14 Q5 45 28 51 Q20 39 30 14Z','M32 52 Q45 51 46 36'],
  leaf:['M9 57 L14 42 Q1 9 57 6 Q58 54 21 47Z','M15 41 Q10 16 51 10 L20 40Z','M10 55 Q24 33 45 18 M23 39 L25 24 M29 33 L44 32'],
  heart:['M32 58 C23 50 -2 30 7 15 Q17 0 32 17 Q48 0 57 15 C67 30 41 50 32 58Z','M30 51 L9 23 15 16 25 17 31 25 18 24Z M33 52 L31 25 44 18 53 22Z','M12 30 L32 40 52 30 M32 40 L32 50'],
  crystal:['M8 24 L19 7 45 7 57 24 32 58Z','M9 24 L21 24 32 9 42 24 32 57Z M43 23 L46 9 55 24Z','M8 24 L56 24 M19 8 L32 57 45 9'],
  sun:['M33 2 L39 14 53 10 49 24 62 32 49 39 54 54 39 49 32 62 24 49 10 54 14 39 2 32 14 24 10 10 25 14Z','M17 32 C17 12 47 12 47 32 C47 52 17 52 17 32Z','M22 30 Q24 20 34 21'],
  star:['M32 3 L40 22 61 24 45 38 50 59 32 47 14 59 19 38 3 24 24 22Z','M32 5 L32 32 7 25 25 24Z M32 32 L48 55 32 46Z M32 32 L57 25 43 37Z','M32 32 L16 56 M32 32 L40 23'],
  moon:['M51 13 C32 2 9 11 7 32 C6 62 49 71 58 34 C33 58 13 14 51 13Z','M19 17 Q-3 49 37 53 Q14 46 19 17Z','M39 21 L42 27 49 29 42 31 39 37 36 31 29 29 36 27Z'],
  wing:['M5 52 L11 29 Q16 18 40 14 L60 4 Q56 21 44 24 L56 21 Q53 31 38 34 L48 33 Q41 46 26 43 L33 47 Q26 55 5 52Z','M8 50 Q14 23 30 22 L54 11 Q42 23 26 28Z','M15 48 L28 32 43 26 M20 48 L32 38'],
  bird:['M5 6 L28 27 33 17 47 21 37 25 36 31 60 6 Q57 32 41 36 L49 52 34 43 26 59 25 42 9 49 21 35 Q8 31 5 6Z','M7 11 L27 32 17 29Z M58 12 L40 35 51 29Z M27 33 L34 24 28 50Z','M33 21 L36 21 M18 21 L25 30 M47 23 L42 30'],
  eye:['M3 33 Q30 -5 61 33 Q32 68 3 33Z','M19 32 C19 14 45 14 45 32 C45 50 19 50 19 32Z','M31 22 L36 33 31 42 27 33Z M14 17 L9 11 M32 11 L32 3 M49 17 L54 11'],
  arrow:['M4 26 L35 26 35 12 61 32 35 53 35 39 4 39 14 32Z','M9 28 L39 28 39 19 57 32 15 32Z','M12 17 L27 17 M12 47 L27 47'],
  swirl:['M4 36 C5 3 49 -5 58 24 Q43 2 21 24 Q44 11 55 35 Q54 55 35 60 Q54 46 41 34 Q39 52 20 50 Q8 48 10 30Z','M15 24 Q18 9 42 11 Q23 11 15 24Z M17 30 Q13 45 33 44 Q19 44 17 30Z','M37 21 Q55 25 50 42 M25 34 Q32 24 39 32 Q36 45 26 39'],
  ring:['M5 32 C5 -2 59 -2 59 32 C59 66 5 66 5 32Z','M12 32 C12 6 52 6 52 32 C52 58 12 58 12 32Z','M13 18 Q29 1 48 16 M15 48 Q30 62 48 48'],
  // Charms and keepsakes
  battery:['M21 11 L26 11 26 4 38 4 38 11 45 11 45 59 19 59 19 11Z','M23 17 L41 17 41 50 23 50Z','M27 23 L37 23 M32 18 L32 28 M26 45 L38 45'],
  bottle:['M21 4 L43 4 43 12 39 12 39 20 Q59 28 52 49 Q48 58 32 58 Q9 58 10 40 Q10 27 25 20 L25 12 21 12Z','M14 36 Q23 30 32 36 Q45 43 50 35 Q54 55 32 55 Q12 54 14 36Z','M20 12 L44 12 M22 18 L42 18 M20 32 L24 28 M20 40 L24 47'],
  clock:['M8 34 C8 3 56 3 56 34 C56 66 8 66 8 34Z M26 4 L38 4 38 10 26 10Z','M13 34 C13 9 51 9 51 34 C51 59 13 59 13 34Z','M32 18 L32 34 44 39 M18 34 L21 34 M32 46 L32 50 M43 34 L47 34'],
  sand:['M11 6 L53 6 53 12 48 12 Q48 25 37 32 Q48 39 48 52 L53 52 53 58 11 58 11 52 16 52 Q16 39 27 32 Q16 24 16 12 L11 12Z','M20 18 L44 18 32 31Z M19 51 L32 39 45 51Z','M13 12 L51 12 M13 52 L51 52 M32 32 L32 36'],
  charm:['M13 13 L32 4 51 13 51 45 32 56 13 45Z','M19 17 L32 9 45 17 45 41 32 49 19 41Z','M32 5 L32 1 M32 49 L32 60 M24 45 L21 57 M40 45 L44 57'],
  fan:['M5 21 Q31 -3 60 21 L32 56Z','M7 21 L17 15 32 54Z M26 11 L38 11 32 54Z M47 14 L58 21 32 54Z','M10 28 Q32 12 54 28 M26 47 Q32 42 39 47'],
  dice:['M5 18 L28 4 57 14 59 44 34 60 6 48Z','M5 18 L28 4 57 14 34 29Z M34 29 L59 14 59 44 34 60Z','M28 15 L32 15 M12 26 L15 27 M24 44 L27 45 M19 35 L21 36 M43 39 L47 36 M50 44 L53 42 M40 34 L43 32'],
  lamp:['M18 6 L46 6 45 13 Q68 32 44 48 L44 53 20 53 20 48 Q-4 32 19 13Z','M30 14 Q13 28 27 46 L38 46 Q50 26 35 14Z','M18 13 L46 13 M18 47 L46 47 M26 53 L25 60 M32 53 L32 62 M38 53 L39 60'],
  crown:['M6 13 L21 26 32 5 43 26 58 13 51 50 13 50Z','M11 20 L21 30 18 42Z M32 12 L40 31 32 42 24 31Z M53 20 L43 30 46 42Z','M14 43 L51 43 M12 53 L52 53'],
  kite:['M32 4 L58 22 32 48 6 22Z','M6 22 L32 4 32 22 58 22 32 48 32 22Z','M32 5 L32 48 Q47 47 40 54 Q32 59 50 60 M7 22 L2 39 M57 22 L62 39'],
  flask:['M16 14 Q31 -3 48 14 Q53 21 48 28 Q66 52 44 57 L20 57 Q-1 52 16 28 Q10 21 16 14Z','M19 15 Q32 7 45 15 Q52 29 32 29 Q12 28 19 15Z','M23 20 L28 21 M36 21 L41 20 M19 40 Q32 51 46 40 M32 37 L32 52'],
  scroll:['M11 8 L53 8 53 15 48 15 48 50 54 50 54 57 10 57 10 50 16 50 16 15 11 15Z','M18 16 L46 16 46 48 18 48Z','M12 15 L52 15 M12 50 L52 50 M24 22 L40 22 M24 29 L37 29 M24 36 L32 36'],
  sweet:['M16 21 L5 15 6 43 17 38 Q31 58 47 39 L59 44 58 16 47 23 Q31 3 16 21Z','M17 24 Q31 8 45 24 L25 44 Q14 40 17 24Z','M12 26 L19 31 11 35 M51 26 L46 31 54 35 M22 34 L36 18 M28 41 L43 26'],
  mask:['M7 7 L24 16 40 16 57 7 53 38 32 58 11 38Z','M11 15 L26 23 32 48 39 23 53 15 49 35 32 54 14 35Z','M14 24 L27 29 22 34 14 30Z M50 24 L37 29 42 34 50 30Z M27 43 L36 43'],
  flag:['M11 6 L18 6 18 11 Q26 5 39 12 Q47 16 57 10 L57 38 Q47 44 35 38 Q24 34 18 41 L18 60 11 60Z','M20 16 Q28 11 41 17 L35 34 Q25 30 20 34Z','M18 10 L18 44 M25 23 Q36 19 49 26'],
  mountain:['M3 53 L20 21 26 29 38 7 61 53Z','M27 32 L38 8 50 33 40 28 35 38Z M8 46 L20 22 24 33 17 31Z','M17 53 L27 33 M38 36 L47 52'],
  box:['M5 18 L59 18 59 30 55 30 55 56 9 56 9 30 5 30Z','M9 33 L55 33 55 56 9 56Z M29 18 Q4 15 16 6 Q28 2 33 18 Q39 3 48 6 Q60 16 35 18Z','M9 30 L55 30 M29 18 L29 56 M36 18 L36 56'],
  pulse:['M2 29 L15 29 24 10 34 42 43 20 50 30 62 30 62 36 47 36 44 31 33 56 23 25 19 36 2 36Z','M2 30 L16 30 24 16 33 48 23 22 18 34 2 34Z','M38 41 L44 25 49 33 60 33']
};

// Art direction per card. First ink lights the scene. Layers are specified
// back to front as subject[:ink], center, diameter and angle in degrees.
const designs = {
  force0:'steel cuff - - 58 -8', force1:'fire flame 34 28 62,fist:steel 31 35 48 -18',
  speed0:'sea wing 20 20 38 -80,boot 36 35 54 -12', speed1:'sun boot - - 56 -17,bolt:ice 24 26 37',
  aim0:'fire target - - 56', aim1:'red heart 28 35 52,arrow:sun 36 30 50 -36',
  tank0:'jade wind - - 54 -14', tank1:'sea wave 32 39 58,drop:ice 33 23 41',
  stride0:'ice cloud 37 26 46,wind:steel 26 39 47',stride1:'rose bird 34 24 49 16,wind:steel 29 45 34',
  springUp0:'sun feather - - 55 -15',springUp1:'ice cloud 32 42 60,arrow:sun 32 33 36 -90,arrow:steel 32 18 31 -90',
  recover0:'jade leaf 37 25 46,wind:sea 27 41 41',recover1:'sea wave 31 37 58,moon:sun 28 21 36 -8',
  touchUp0:'rose feather 36 27 49 24,grip:steel 21 43 27',touchUp1:'violet cloud 34 32 57,feather:sun 30 31 43 -12',
  stretch0:'steel wing 32 33 53 -14',stretch1:'ice wing 19 26 37 -76,wing 45 26 37,feather:steel 31 37 49 -34',
  cut:'ice feather 32 32 58 8,sword:steel 32 33 47 91',
  leaf:'jade leaf 28 28 53 -15,shuttle:sun 44 42 30 -26',
  frost:'ice net 34 37 52,crystal:steel 25 24 41 12',
  thunder:'violet racket:steel 30 33 56,bolt:sun 36 28 42',
  spring:'sea ring 32 44 38,drop 32 26 42,leaf:jade 45 34 23',
  coil:'violet grip:steel 32 32 58,coil:sun 30 34 34 42',
  third:'jade feather 19 35 36 -63,feather 33 30 41 -36,feather:sun 44 35 36 -12',
  switch:'sea arrow 28 22 43,arrow:sun 36 42 43 180',
  rescue:'sun wing 20 36 38 -90,wing 45 36 38,shuttle:steel 33 21 33 -44',
  poise:'ice grip 31 34 61 17,ring:sun 40 23 33',
  footwork:'sea sole 23 29 42 -45,sole:steel 43 36 38 -10',
  breath:'jade heart 33 29 53,wind:steel 28 40 39 -16',
  battery:'sun battery 31 31 57 23,bolt:fire 34 35 34',
  glass:'ice racket 30 32 59,crystal:steel 38 24 31',
  rush:'fire net:steel 27 29 45,boot 40 39 42 -19',
  anchor:'ice wave 30 44 44,hook:sun 31 29 54 20',
  sparkDebt:'fire coil 31 33 54 28,clock:sun 41 25 39 -8',
  silk:'rose racket 32 33 57 11,feather:steel 28 29 37 40',
  first:'ice wind 22 23 36,racket:sun 34 34 55 -10',
  surge:'violet wind 29 35 57,bolt:ice 37 30 48',
  reserve:'jade bottle 31 32 55 -14,heart:red 36 39 26',
  counter:'sun coil 22 41 37 39,ball:steel 42 21 34 -17',
  relay:'fire racket 22 34 44 -32,racket:ice 43 30 44 -14',
  rations:'jade box 32 33 55 -6,leaf:sea 39 26 29',
  weave:'sea net 32 32 48 45,swirl:sun 32 32 36',
  tempoBank:'violet battery 34 31 58 -19,shuttle:sun 26 31 37 6',
  chase:'fire swirl 26 29 47,arrow:sun 37 40 41 -37',
  netCharge:'violet net 32 37 50,bolt:ice 32 28 46',
  pressLine:'fire arrow 26 27 49 46,target:sun 43 44 33',
  rebound:'red ball 31 34 48,arrow:sun 37 24 41 -41',
  switchGrip:'sea grip 32 32 60,grip:fire 32 32 53 90',
  deepRest:'ice mountain 32 37 56,moon:sun 25 22 37',
  tuning:'sea racket 30 31 56,coil:steel 40 39 30 29',
  lastCall:'red bell 32 32 55 -11,pulse:sun 32 32 38',
  cleanArc:'jade ring 32 30 54,eye:steel 32 30 43',
  highGear:'steel boot 29 34 52,feather:sun 36 23 41',
  powerCore:'fire weight 32 32 56,feather:steel 32 37 30 11',
  swiftSole:'jade wind 21 25 41,sole 39 33 53 10',
  ironLung:'steel guard 32 32 57,wind:jade 32 29 37',
  sweetSpot:'sun racket:steel 31 32 58,target 38 24 31',
  longArm:'ice wing 39 24 42,grip:sun 24 40 39',
  jumpSpring:'violet coil 28 44 33,boot:sun 35 21 43 -9',
  critFeather:'fire flame 36 31 55,feather:sun 28 33 52 -4',
  phantomDrop:'violet shuttle 24 27 43 -31,shuttle:ice 39 37 43 -31',
  shockWave:'ice wave 30 35 54,racket:sun 34 29 49 10',
  siphonHit:'violet drop 32 29 54,bolt:sun 32 36 31',
  mirageStep:'rose boot 38 25 45 -22,boot:violet 25 37 43 -22',
  comboSpark:'sun star 43 19 32,star:fire 20 42 32,bolt:steel 32 31 39',
  netTrap:'red net 32 30 55,hook:sun 27 35 41 -13',
  overdriveHit:'violet racket 32 32 56,pulse:sun 32 31 46',
  rescueMid:'jade arrow 14 32 29,arrow 50 32 29 180,heart:rose 32 32 35',
  stepChase:'sun boot 26 32 52,arrow:steel 39 35 37 14',
  supportTap:'sea wing 21 32 39 -92,racket:steel 38 32 51',
  berserk:'red flame 25 27 49,mallet:fire 33 33 55',
  bloodEngine:'red heart 32 32 55,pulse:sun 32 31 43',
  fragileEdge:'ice crystal 27 32 50 -8,sword:steel 35 32 52 -12',
  heavyGuard:'steel guard 32 32 58,weight:sun 32 28 33',
  gambler:'red dice 32 32 54 -13',
  apexHunter:'fire bow 32 32 58,star:sun 16 16 22',
  flowMaster:'sea cloud:steel 37 20 39,wave 29 38 53',
  skillVortex:'violet swirl 31 33 56,crystal:ice 32 30 27',
  gFerry:'sun wave:sea 32 43 47,feather 30 26 49 17',
  gStorm:'violet cloud 31 21 52,wave:ice 33 44 40,bolt:sun 32 33 44',
  gSilk:'sun net 32 33 52,wing:rose 29 30 38',
  gWings:'sun wing 18 25 35 -85,wing 46 25 35,boot:steel 33 36 39',
  gClock:'sun clock 33 29 54 -8,coil:fire 20 42 25 23',
  gMirror:'sun grip 22 42 35,ring 37 25 48,moon:ice 37 25 31',
  gNerve:'red heart 32 34 52,crown:sun 32 17 36',
  gDrum:'fire drum 32 33 54 5,star:sun 32 37 27',
  gHook:'sun hook 29 30 55 17,shuttle:steel 39 32 28 -10',
  gSpring:'sea wave 34 35 54,leaf:sun 30 25 43,drop:ice 23 39 23',
  gFlare:'sun sun 32 26 46,mountain:fire 32 40 46',
  gChain:'sun bell 25 30 48 -15,bell:fire 43 36 38 16',
  gTitan:'sun wing 21 26 40 -82,mallet 36 32 54 6',
  gPhantom:'violet net:sun 32 32 52,mask 31 29 41',
  gDynamo:'sun ring 32 32 57,swirl:fire 32 32 46,bolt 32 32 31',
  gPhoenix:'fire flame 33 33 55,bird:sun 31 30 48',
  gSovereign:'sun feather:steel 32 27 53 -28,crown 32 38 50',
  gChrono:'violet sand:sun 32 32 57 -16,pulse:ice 32 31 44',
  flash:'ice bolt 24 31 51,shuttle:sun 39 34 47 -9',
  amber:'sun racket 29 35 54,crystal:fire 38 22 32 16',
  relayStep:'sea wave 30 42 46,boot:steel 34 23 44 -22',
  forkSpark:'violet bolt 23 31 46 -11,bolt:ice 40 31 45 23',
  iceheart:'ice crystal 32 33 56,heart:steel 32 27 32',
  hawk:'sun bird 32 32 59 16', current:'ice wave 32 22 46 180,wave:sea 32 41 49',
  pulse:'rose ring 32 31 50,pulse:sun 32 31 49',
  ember:'fire flame 34 30 55,star:sun 31 39 27',
  nova:'red sword 27 27 51 5,sword:sun 38 38 43 5',
  tide:'sea swirl 32 32 58,wave:ice 32 31 37',
  redEcho:'red feather 31 31 56 164,bird:sun 23 26 35',
  aurora:'rose wing 19 26 38 -83,wing:ice 45 26 38,shuttle:sun 32 36 47 -45',
  zenith:'violet sun 32 32 58,moon:ice 32 32 41,star:sun 32 32 23',
  mint:'jade leaf 21 30 39 -74,leaf 39 26 42 6,drop:ice 32 41 32',
  cell:'violet cloud 32 27 56,bolt:sun 30 37 43',
  needle:'rose heart 30 32 50,sword:steel 33 31 54 16',
  jet:'ice wind 32 32 57 -17,wing:steel 38 27 36',
  smite:'fire mallet 31 32 55,bolt:sun 37 28 38',
  calm:'ice ring 31 29 50,drop:sea 31 29 35,wind:steel 32 46 32',
  charge:'violet drum 31 32 57,bolt:sun 32 31 40',
  rallyMed:'red flask 31 32 56 -16',redBlade:'red sword 32 32 54 89,sword:fire 32 32 55',
  kite:'rose kite 32 32 56 -13', lantern:'fire lamp 32 32 58,star:sun 32 29 31',
  clasp:'sea ring 32 33 54,wind:sun 32 32 44 -26',salt:'ice sweet 32 32 57 -19',
  sundial:'violet moon:sun 26 26 43,sand 39 36 41 10',paper:'jade fan 30 31 55 -14,wind:steel 39 34 34',
  jade:'sea charm 32 32 56,guard:jade 32 29 34', decree:'fire scroll 32 32 56 13,wind:sun 32 32 38',
  hourglass:'sun sand 32 32 56 20',duet:'rose feather 24 33 44 -63,feather:ice 40 33 44 -13',
  eclipse:'violet sun 27 28 48,moon:steel 32 28 42,dice:ice 44 42 27',rebirth:'red bird 32 30 58,heart:sun 32 36 32'
};
const groups = {
  school:{
    power:'fire flame 25 28 49,shuttle:sun 36 34 51',trick:'sea mask 32 32 54,moon:sun 32 17 25',
    endure:'jade guard 32 32 57,leaf:sun 32 28 37',arcane:'ice swirl 32 32 57,star:sun 32 32 33',
    gambit:'sun flag 32 32 55,bolt:red 33 25 27'
  },
  combo:{
    bolt:'sun cloud:steel 33 20 43,bolt 22 35 35,bolt:fire 41 37 37',
    mist:'sea net 32 35 50,cloud:steel 30 26 45',dew:'jade leaf 28 33 51,drop:ice 41 20 29',
    lens:'violet ring:sun 32 31 54,mask 32 30 36',stride:'ice sole 32 32 53 -20,star:steel 17 20 24',
    song:'fire lamp 24 28 47,lamp:sun 43 36 38',balance:'jade bird 32 28 49,arrow:sun 30 44 39 180',
    stream:'sea wave 22 38 38,wave:ice 39 29 44', hunter:'sun bow 30 33 53,shuttle:steel 43 19 30',
    frost:'ice moon 32 30 48,crystal 37 36 35',spark:'fire star 29 26 51,flame:sun 35 36 39',
    torch:'violet moon 27 25 44,lamp:fire 39 36 40',pearl:'ice moon 34 24 41,wave:steel 30 40 45',
    storm:'fire guard 32 32 56,bolt:sun 32 30 44',moon:'rose ring:ice 32 32 54,leaf 31 34 34,moon:sun 32 28 36',
    orbit:'ice kite:sun 34 22 39,wave 29 41 46',phoenix:'red flame 20 33 37,flame 44 33 37,bird:sun 32 26 48'
  },
  tactic:{
    攻攻:'fire shuttle 22 29 42,shuttle:sun 40 34 43', 变变:'sea mask 24 32 44 -14,mask:violet 41 31 44 14',
    稳稳:'jade mountain 32 26 49,guard:sun 32 39 40', 能能:'ice star 31 15 26,racket 24 35 44,racket:violet 42 35 39',
    逆逆:'sun flag 25 28 43,racket:fire 38 34 45', 攻变:'fire mask:sea 33 30 51,shuttle 27 35 38',
    攻稳:'jade guard 32 32 55,sword:fire 32 32 50', 攻能:'fire bow 32 32 54,bolt:ice 32 32 37',
    攻逆:'red dice 31 29 48,shuttle:sun 36 36 35', 变稳:'sea eye 30 26 47,hook:jade 37 37 39',
    变能:'ice swirl 32 32 52,arrow:jade 32 32 45 -25', 变逆:'sun arrow:sea 27 37 44 180,mask 35 27 43',
    稳能:'jade boot 32 34 52,battery:ice 37 27 38 14', 稳逆:'jade target 32 32 52,flag:sun 32 31 36',
    能逆:'ice dice:sun 32 32 52,bolt 32 32 43'
  },
  seal:{
    accel:'ice bird 32 32 56',power:'fire mallet 32 32 56',control:'sea wave 32 32 54',
    regen:'fire flame 32 32 56',stamCost:'steel mountain 32 32 56',move:'jade boot 32 32 56',
    jump:'violet bolt 32 32 56',touch:'ice moon 32 32 56',final:'sun crown 32 32 56'
  }
};
const skillFrame = {
  learn:'steel', art:'ice wing 16 36 29 -90,wing 48 36 29', flow:'violet swirl 32 32 61',
  thrift:'jade feather 18 32 38 -83',follow:'fire arrow 32 46 40',echo:'sea ring 32 32 55',
  shock:'sun bolt 18 37 35',craft:'rose crown 32 18 44'
};
function recipe(id, group) {
  if (group) return groups[group]?.[id];
  if (id?.includes(':')) return skillFrame[id.split(':')[0]];
  return designs[id];
}

// Compile once. The only implicit commands in the artwork are line segments.
function compile(path) {
  const args=path.match(/[MLQCZ]|-?\d+(?:\.\d+)?/g), out=[];
  const commands={M:['moveTo',2],L:['lineTo',2],Q:['quadraticCurveTo',4],C:['bezierCurveTo',6],Z:['closePath',0]};
  for(let i=0;i<args.length;){
    const [op,n]=commands[args[i]]?commands[args[i++]]:commands.L;
    out.push([op,args.slice(i,i+n).map(Number)]);
    i+=n;
  }
  return out;
}
const paths={}, scenes=new Map();
function scene(spec) {
  if (scenes.has(spec)) return scenes.get(spec);
  const ink=spec.split(' ')[0], body=spec.slice(ink.length).trim();
  const layers=body?body.split(',').map(raw=>{
    const [obj,x,y,d,a]=raw.split(' '), [name,tone=ink]=obj.split(':');
    const pathsForShape=paths[name]||=shapes[name].map(compile);
    return {paths:pathsForShape,colors:inks[tone],x:+x||32,y:+y||32,s:(+d||56)/64,rotation:(+a||0)*Math.PI/180};
  }):[];
  const item={ink:inks[ink],layers};
  scenes.set(spec,item);
  return item;
}
function path(g,ops){
  g.beginPath();
  for (const [op,args] of ops) g[op](...args);
}
function drawObject(g,layer,small) {
  const {paths,colors:[lit,mid,dark]}=layer;
  g.save();g.translate(layer.x,layer.y);g.rotate(layer.rotation);g.scale(layer.s,layer.s);g.translate(-32,-32);
  const metal=g.createLinearGradient(15,6,46,56);
  metal.addColorStop(0,lit);metal.addColorStop(.34,mid);metal.addColorStop(.73,dark);metal.addColorStop(1,mid);
  path(g,paths[0]);
  g.strokeStyle='#081321';g.lineWidth=small?6:4;g.stroke();
  g.fillStyle=metal;g.fill();
  g.lineWidth=small?2.4:1.7;g.strokeStyle=lit;g.stroke();
  path(g,paths[1]);
  g.fillStyle=lit;g.fill();g.strokeStyle=dark;g.lineWidth=1;g.stroke();
  if(!small||layer.s>.63) {
    path(g,paths[2]);g.strokeStyle=dark;g.lineWidth=3.2;g.stroke();
    g.strokeStyle='#fff5d7';g.lineWidth=1.5;g.stroke();
  }
  g.restore();
}
function draw(ui,item,x,y,size,backdrop=false) {
  const {id,group}=item, spec=recipe(id,group);
  if (!spec) return false;
  const {ink,layers}=scene(spec),g=ui.g;
  const skill=!group&&id.split(':')[1];
  g.save();g.translate(x,y);g.scale(size/64,size/64);g.translate(-32,-32);
  g.lineJoin='round';g.lineCap='round';
  if (backdrop) {
    const halo=g.createRadialGradient(32,32,4,32,32,49);
    halo.addColorStop(0,ui.alpha(ink[1],.7));halo.addColorStop(.55,ui.alpha(ink[2],.5));halo.addColorStop(1,ui.alpha(ink[2],0));
    g.fillStyle=halo;g.fillRect(-20,-20,104,104);
    g.save();g.translate(32,32);
    g.strokeStyle=ui.alpha(ink[0],.24);g.lineWidth=.75;
    for(let k=0;k<3;k++){
      g.beginPath();g.arc(0,0,28+k*3,k*2.1-1,k*2.1+.87);g.stroke();
    }
    for(let i=0;i<12;i++){
      g.rotate(2.4);
      g.fillStyle=ui.alpha(ink[0],i%3?.28:.6);
      g.fillRect(27+i%5*2,-.5,i%3?8:2,i%3?.64:2);
    }
    g.restore();
  }
  for (const layer of layers) drawObject(g,layer,size<29);
  if(skill && ui.YY.SKILLS[skill]){
    const plain=id.startsWith('learn:'), sy=id.startsWith('craft:')?38:id.startsWith('follow:')?25:32;
    if(!plain)ui.circle(32,sy,19,'#0e2339',ink[0],1.5);
    ui.YY.SkillIcons.draw(g,skill,32,sy,plain?49:33,ui.YY.SKILLS[skill].color,null);
  }
  g.restore();
  return true;
}
module.exports={draw,recipe};
