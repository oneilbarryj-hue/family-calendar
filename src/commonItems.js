// Starter suggestions, so typing helps even for things never bought before.
const list = (text) => text.split(',').map(x => x.trim())

export const COMMON_ITEMS = {
  groceries: list(`Apples, Applesauce, Avocados, Bacon, Bagels, Baking powder, Baking soda, Bananas, Basil,
    BBQ sauce, Beans, Beef broth, Bell peppers, Blueberries, Bread, Breadcrumbs, Broccoli, Brown sugar, Butter,
    Cabbage, Carrots, Cauliflower, Celery, Cereal, Cheddar cheese, Cherries, Chicken breasts, Chicken broth,
    Chicken thighs, Chips, Chocolate chips, Cilantro, Cinnamon, Coffee, Cookies, Corn, Crackers, Cream cheese,
    Cucumbers, Deli ham, Deli turkey, Diced tomatoes, Eggs, English muffins, Feta, Fish sticks, Flour,
    Frozen pizza, Frozen vegetables, Garlic, Ginger, Goldfish crackers, Granola bars, Grapes, Green beans,
    Ground beef, Ground turkey, Guacamole, Half and half, Ham, Heavy cream, Honey, Hot dog buns, Hot dogs,
    Hamburger buns, Hot sauce, Hummus, Ice, Ice cream, Italian seasoning, Jelly, Juice, Ketchup, Lemons,
    Lettuce, Limes, Macaroni and cheese, Mangoes, Maple syrup, Marinara sauce, Mayonnaise, Meatballs, Milk,
    Mozzarella, Muffins, Mushrooms, Mustard, Oatmeal, Olive oil, Olives, Onions, Orange juice, Oranges,
    Pancake mix, Parmesan, Pasta, Peaches, Peanut butter, Pears, Peas, Pepper, Pepperoni, Pickles, Pineapple,
    Pita bread, Pizza dough, Popcorn, Pork chops, Potatoes, Pretzels, Raspberries, Ranch dressing, Rice,
    Rotisserie chicken, Salad dressing, Salmon, Salsa, Salt, Sausage, Seltzer, Shredded cheese, Shrimp, Soda,
    Sour cream, Soy sauce, Spaghetti, Spinach, Steak, Strawberries, String cheese, Sugar, Sweet potatoes,
    Taco seasoning, Tomato sauce, Tomatoes, Tortilla chips, Tortillas, Tuna, Vanilla extract, Vegetable oil,
    Vinegar, Waffles, Watermelon, Yogurt, Zucchini`),
  household: list(`Aluminum foil, Batteries, Bleach, Body wash, Conditioner, Cotton swabs, Deodorant,
    Dish soap, Dishwasher pods, Dryer sheets, Floss, Glass cleaner, Hand soap, Laundry detergent, Light bulbs,
    Lotion, Mouthwash, Napkins, Paper plates, Paper towels, Parchment paper, Plastic wrap, Razors,
    Sandwich bags, Shampoo, Sponges, Sunscreen, Tissues, Toilet paper, Toothbrushes, Toothpaste,
    Trash bags, Wipes, Ziploc bags`),
  kids: list(`Backpack, Band-Aids, Children's vitamins, Crayons, Folders, Glue sticks, Hair ties,
    Juice boxes, Lunch snacks, Markers, Notebooks, Pencils, Socks, Water bottle`),
  wishlist: [],
}
