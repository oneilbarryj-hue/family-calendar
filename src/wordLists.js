// Word lists for the daily word games. All family friendly.

const RAW = `apple beach bread brick brush candy chair chalk chest chime clock cloud coach coral crane crown daisy dance dream drink eagle earth fairy feast fence field flame floor flour frost fruit giant glass globe grape grass green happy heart honey horse house juice kitty knife laugh lemon light lunch magic maple melon mouse music night ocean olive paint panda paper party peach pearl piano pizza plant plate pouch prize queen quilt radio river robin round salad scoop shell shirt skate sleep smile snack snake snowy spice spoon sport stamp stone story sugar sunny sweet table tiger toast tooth towel train trail truck uncle wagon water whale wheat wheel woods zebra bacon beard bloom boost brain brave cabin cable carry catch cheer cider climb cocoa comic couch crumb curry dairy delta diner dizzy donut eight elbow empty enjoy equal extra fancy fiber flute focus forest fresh friend gentle ghost giddy glove goose grace grain greet group guest guide habit hello hobby hotel humor hurry igloo image jelly jolly jumbo kayak koala label large later lemon level lilac linen lucky mango march marsh meadow merry metal might model money month moose motor mount movie nanny noble north novel nurse olive onion orbit otter paste pasta pause pedal penny phone pilot pitch place plain plane plumb polar porch pound power press pride print pupil puzzle quick quiet quote rabbit raise ranch reach relax rider ridge rival roast robot rocky rough route royal ruler sauce scarf scene scout seven shade shape share sharp sheep sheet shelf shine shore short shout sight silly since skill slide small smart smoke solid sound south space spark speak speed spend spill split spoke spray squad stack staff stage stair stand star? start state steam steel stick still stool storm straw study style sugar super swing sword teach teddy thank theme thick thing think third three throw thumb tiger timer toast token total touch tower trace track trade trick truly trust truth twice uncle under union until upper urban usual valid value video visit vital voice waltz watch weary weave whole wider width windy witch woman world worth wrist wrong young youth`
  .split(/\s+/).filter(w => /^[a-z]{5}$/.test(w))
export const ANSWERS = [...new Set(RAW)]

export const THEMES = {
  Kitchen: ['SPOON', 'FORK', 'KNIFE', 'PLATE', 'BOWL', 'OVEN', 'STOVE', 'WHISK', 'TOASTER', 'SINK', 'FRIDGE', 'MIXER', 'LADLE'],
  Animals: ['TIGER', 'ZEBRA', 'PANDA', 'HORSE', 'MOUSE', 'RABBIT', 'MONKEY', 'LION', 'OTTER', 'DOLPHIN', 'GIRAFFE', 'KOALA'],
  Winter: ['SNOW', 'SLED', 'MITTEN', 'SCARF', 'COCOA', 'FROST', 'ICICLE', 'SKATES', 'BOOTS', 'COAT', 'HAT', 'IGLOO'],
  Garden: ['TULIP', 'DAISY', 'ROSE', 'SEED', 'SOIL', 'WORM', 'TROWEL', 'SPROUT', 'HOSE', 'PETAL', 'LEAF', 'BLOOM'],
  Ocean: ['WHALE', 'SHARK', 'CORAL', 'SHELL', 'WAVE', 'TIDE', 'CRAB', 'SEAL', 'BEACH', 'SAND', 'KELP', 'OCTOPUS'],
  Space: ['MOON', 'STAR', 'COMET', 'ROCKET', 'ORBIT', 'PLANET', 'SOLAR', 'GALAXY', 'EARTH', 'MARS', 'VENUS', 'ALIEN'],
  School: ['PENCIL', 'ERASER', 'BOOK', 'DESK', 'CLASS', 'RULER', 'LUNCH', 'BELL', 'CHALK', 'GLUE', 'PAPER', 'RECESS'],
  Sports: ['SOCCER', 'TENNIS', 'GOLF', 'HOCKEY', 'SWIM', 'RUGBY', 'RACE', 'TEAM', 'BALL', 'SKATE', 'BASEBALL', 'ARCHERY'],
  Fruit: ['APPLE', 'PEACH', 'GRAPE', 'LEMON', 'MANGO', 'BERRY', 'MELON', 'PLUM', 'PEAR', 'BANANA', 'CHERRY', 'ORANGE'],
  Weather: ['RAIN', 'SNOW', 'WIND', 'CLOUD', 'STORM', 'SUNNY', 'FOG', 'THUNDER', 'BREEZE', 'RAINBOW', 'HAIL', 'MIST'],
  Home: ['SOFA', 'BED', 'LAMP', 'DOOR', 'WINDOW', 'TABLE', 'CHAIR', 'RUG', 'SHELF', 'CLOCK', 'PORCH', 'GARAGE'],
  Holiday: ['GIFT', 'TREE', 'STAR', 'CANDY', 'BELLS', 'WREATH', 'COOKIE', 'SANTA', 'ELF', 'SLEIGH', 'MERRY', 'TINSEL'],
}
