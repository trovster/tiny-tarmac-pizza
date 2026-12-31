import type { Verdict } from './Toppings'

/** What people say when they lift the lid. */
export const SAID: Record<Verdict, string[]> = {
  perfect: ['“It’s ROUND. All of it. Everywhere.”', '“I’m going to frame this one.”', '“Did you walk it here? Very gently?”', '“Tell your boss you’re a genius.”', '“I could cry. I might.”'],
  good: ['“Lovely. Only slightly on a slant.”', '“That’ll do nicely.”', '“A pepperoni has emigrated. Forgivable.”', '“Good pizza. Good truck. Good night.”'],
  lopsided: ['“Half margherita, half everything.”', '“Did you come here sideways?”', '“Why is it all on one side?”', '“I’ll eat it from the heavy end.”', '“It’s very… modern.”'],
  ruined: ['“That’s not a pizza, it’s a heap.”', '“It was round when you left, was it?”', '“I ordered a pizza, not a landslide.”', '“Is this a calzone? Did you make me a calzone?”'],
}
export const SIDE: Record<'left' | 'right' | 'front' | 'back', string> = {
  left: '“Everything’s gone left. Very political.”', right: '“It’s all on the right. Do you only turn left?”',
  front: '“All piled at the front. Met a wall, did we?”', back: '“It’s all at the back. Somebody’s keen.”',
}
export const COLD = ['“It’s colder than my ex.”', '“Lovely. A pizza lolly.”', '“Stone cold. Like my welcome.”']
export const DROPPED = '“Why is there grit on it?”'
