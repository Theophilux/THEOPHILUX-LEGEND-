export type TriviaDifficulty = 'easy' | 'medium' | 'hard';

export interface TriviaQuestion {
  id: string;
  difficulty: TriviaDifficulty;
  question: string;
  options: string[];
  answer: string;
}

export const TRIVIA_LIST: TriviaQuestion[] = [
  // EASY
  {
    id: 't1',
    difficulty: 'easy',
    question: 'Which Kenyan city is known as the Coastal Paradise?',
    options: ['Kisumu', 'Mombasa', 'Nakuru', 'Eldoret'],
    answer: 'Mombasa',
  },
  {
    id: 't2',
    difficulty: 'easy',
    question: 'What is the highest mountain in Kenya?',
    options: ['Mount Elgon', 'Mount Longonot', 'Mount Kenya', 'Kilimanjaro'],
    answer: 'Mount Kenya',
  },
  {
    id: 't3',
    difficulty: 'easy',
    question: 'Which popular mobile money service originated in Kenya?',
    options: ['PayPal', 'Venmo', 'M-Pesa', 'Apple Pay'],
    answer: 'M-Pesa',
  },
  {
    id: 't4',
    difficulty: 'easy',
    question: 'How many counties make up the Republic of Kenya?',
    options: ['30', '47', '52', '60'],
    answer: '47',
  },
  {
    id: 't5',
    difficulty: 'easy',
    question: 'What is the traditional Kenyan staple food made from maize flour?',
    options: ['Pilau', 'Ugali', 'Chapati', 'Mandazi'],
    answer: 'Ugali',
  },
  {
    id: 't6',
    difficulty: 'easy',
    question: 'What color on the Kenyan flag represents the people of Kenya?',
    options: ['Black', 'Red', 'Green', 'White'],
    answer: 'Black',
  },
  {
    id: 't7',
    difficulty: 'easy',
    question: 'Which national park in Kenya is world-famous for the wildebeest migration?',
    options: ['Amboseli', 'Tsavo', 'Masai Mara', 'Aberdare'],
    answer: 'Masai Mara',
  },
  {
    id: 't8',
    difficulty: 'easy',
    question: 'What currency is officially used in Kenya?',
    options: ['Dollar', 'Shilling', 'Euro', 'Pound'],
    answer: 'Shilling',
  },
  {
    id: 't9',
    difficulty: 'easy',
    question: 'Which lake in Nakuru is famous for millions of pink flamingos?',
    options: ['Lake Victoria', 'Lake Nakuru', 'Lake Naivasha', 'Lake Turkana'],
    answer: 'Lake Nakuru',
  },
  {
    id: 't10',
    difficulty: 'easy',
    question: 'What is the capital city of Kenya?',
    options: ['Mombasa', 'Kisumu', 'Nairobi', 'Eldoret'],
    answer: 'Nairobi',
  },

  // MEDIUM
  {
    id: 't11',
    difficulty: 'medium',
    question: 'Which Kenyan marathon legend broke the 2-hour marathon barrier in Vienna?',
    options: ['Eliud Kipchoge', 'David Rudisha', 'Paul Tergat', 'Vivian Cheruiyot'],
    answer: 'Eliud Kipchoge',
  },
  {
    id: 't12',
    difficulty: 'medium',
    question: 'What is the deepest lake in Kenya, located in the northern Rift Valley?',
    options: ['Lake Victoria', 'Lake Turkana', 'Lake Baringo', 'Lake Naivasha'],
    answer: 'Lake Turkana',
  },
  {
    id: 't13',
    difficulty: 'medium',
    question: 'Which Kenyan author wrote the acclaimed novel "Weep Not, Child"?',
    options: ['Ngũgĩ wa Thiong\'o', 'Binyavanga Wainaina', 'Meja Mwangi', 'Margaret Ogola'],
    answer: "Ngũgĩ wa Thiong'o",
  },
  {
    id: 't14',
    difficulty: 'medium',
    question: 'In what year did Kenya gain its independence from Britain?',
    options: ['1952', '1960', '1963', '1964'],
    answer: '1963',
  },
  {
    id: 't15',
    difficulty: 'medium',
    question: 'What is the second-highest mountain in Kenya?',
    options: ['Mount Elgon', 'Mount Kenya', 'Mount Longonot', 'Mount Kilimanjaro'],
    answer: 'Mount Elgon',
  },
  {
    id: 't16',
    difficulty: 'medium',
    question: 'Which Kenyan musician won the MTV Europe Music Award for Best African Act?',
    options: ['Sauti Sol', 'Nyashinski', 'Bien', 'Khaligraph Jones'],
    answer: 'Sauti Sol',
  },
  {
    id: 't17',
    difficulty: 'medium',
    question: 'What does the white stripe on the Kenyan shield and spears symbolize?',
    options: ['Peace and unity', 'The blood of freedom', 'Agriculture', 'The sky'],
    answer: 'Peace and unity',
  },
  {
    id: 't18',
    difficulty: 'medium',
    question: 'Which coastal town in Kenya is recognized as a UNESCO World Heritage site with ancient Swahili architecture?',
    options: ['Malindi', 'Lamu Old Town', 'Watamu', 'Kilifi'],
    answer: 'Lamu Old Town',
  },
  {
    id: 't19',
    difficulty: 'medium',
    question: 'What is the name of the traditional Mijikenda sacred forests found along the coast of Kenya?',
    options: ['Mau Forest', 'Kayas', 'Karura Forest', 'Arabuko Sokoke'],
    answer: 'Kayas',
  },
  {
    id: 't20',
    difficulty: 'medium',
    question: 'Which Kenyan middle-distance runner holds world records in 800 meters?',
    options: ['David Rudisha', 'Faith Kipyegon', 'Eliud Kipchoge', 'Emmanuel Wanyonyi'],
    answer: 'David Rudisha',
  },

  // HARD
  {
    id: 't21',
    difficulty: 'hard',
    question: 'Which prehistoric site in northern Kenya yielded the famous nearly complete Homo erectus skeleton known as the Turkana Boy?',
    options: ['Olduvai Gorge', 'Koobi Fora', 'Olorgesailie', 'Hyrax Hill'],
    answer: 'Koobi Fora',
  },
  {
    id: 't22',
    difficulty: 'hard',
    question: 'What was the original colonial name of Nairobi before it became the capital city?',
    options: ['Port Reitz', 'Enkare Nyrobi (Place of Cool Waters)', 'Fort Jesus', 'Uganda Railway Depot'],
    answer: 'Enkare Nyrobi (Place of Cool Waters)',
  },
  {
    id: 't23',
    difficulty: 'hard',
    question: 'Which Kenyan woman won the Nobel Peace Prize in 2004 for her contribution to sustainable development and democracy?',
    options: ['Wangari Maathai', 'Lupita Nyong\'o', 'Grace Ogot', 'Judith Mbula Bahemuka'],
    answer: 'Wangari Maathai',
  },
  {
    id: 't24',
    difficulty: 'hard',
    question: 'What is the exact elevation of the highest peak of Mount Kenya (Point Batian)?',
    options: ['4,521 meters', '5,199 meters', '5,895 meters', '3,845 meters'],
    answer: '5,199 meters',
  },
  {
    id: 't25',
    difficulty: 'hard',
    question: 'Which botanical reserve in Kilifi is home to the largest remaining patch of northern coastal dry forest in East Africa?',
    options: ['Arabuko Sokoke Forest', 'Kakamega Forest', 'Mount Kenya Forest', 'Mau Complex'],
    answer: 'Arabuko Sokoke Forest',
  },
  {
    id: 't26',
    difficulty: 'hard',
    question: 'Which treaty in 1886 partitioned spheres of influence in East Africa between Germany and Great Britain?',
    options: ['Berlin Conference Treaty', 'Heligoland-Zanzibar Treaty', 'Anglo-German Agreement', 'Nairobi Convention'],
    answer: 'Anglo-German Agreement',
  },
  {
    id: 't27',
    difficulty: 'hard',
    question: 'What is the scientific name of the national tree of Kenya (Wild Fig / Mukuyu)?',
    options: ['Ficus sycomorus', 'Acacia xanthophloea', 'Vachellia tortilis', 'Eucalyptus globulus'],
    answer: 'Ficus sycomorus',
  },
  {
    id: 't28',
    difficulty: 'hard',
    question: 'Which Kenyan palaeoanthropologist discovered fossil hominid remains of Australopithecus boisei at Olduvai Gorge?',
    options: ['Louis Leakey', 'Richard Leakey', 'Meave Leakey', 'Kamoya Kimeu'],
    answer: 'Louis Leakey',
  },
  {
    id: 't29',
    difficulty: 'hard',
    question: 'What is the name of the traditional subterranean water catchments and wells carved into rock in arid northern Kenya?',
    options: ['Ng\'ulia Springs', 'Lorian Swamp', 'Pan African Aquifers', 'Kasarani Basin'],
    answer: 'Ng\'ulia Springs',
  },
  {
    id: 't30',
    difficulty: 'hard',
    question: 'In what year was the Kenya-Uganda railway completed, reaching the shores of Lake Victoria at Kisumu (Port Florence)?',
    options: ['1895', '1901', '1914', '1920'],
    answer: '1901',
  }
];
