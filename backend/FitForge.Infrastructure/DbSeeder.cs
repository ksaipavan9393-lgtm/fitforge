using FitForge.Domain;

namespace FitForge.Infrastructure;

public static class DbSeeder
{
    private static FoodItem F(
        string name,
        string desc,
        int cal,
        int pro,
        int carb,
        int fat,
        string cat,
        string origin,
        bool veg,
        bool vegan,
        double srv) => new()
        {
            Name = name,
            Description = desc,
            CaloriesPer100g = cal,
            ProteinPer100g = pro,
            CarbsPer100g = carb,
            FatPer100g = fat,
            Category = cat,
            Origin = origin,
            IsVegetarian = veg,
            IsVegan = vegan,
            ServingSizeDefault = srv
        };

    public static void Seed(FitForgeDbContext context)
    {
        var foodCatalog = new[]
        {
            // 1. Raw Spices, Aromatics & Tadka Ingredients (24)
            F("Green Chilli (Hari Mirch)", "Fresh Indian green chillies", 40, 2, 10, 0, "ingredient", "india", true, true, 10),
            F("Red Chilli Powder (Lal Mirch)", "Ground dried red chilli spice", 282, 13, 50, 14, "ingredient", "india", true, true, 5),
            F("Turmeric Powder (Haldi)", "Ground golden turmeric spice", 312, 10, 67, 3, "ingredient", "india", true, true, 5),
            F("Coriander Powder (Dhania)", "Ground roasted coriander seeds", 298, 12, 55, 18, "ingredient", "india", true, true, 5),
            F("Cumin Seeds (Jeera)", "Whole aromatic cumin seeds for tadka", 375, 18, 44, 22, "ingredient", "india", true, true, 5),
            F("Mustard Seeds (Rai / Sarson)", "Black or brown tempering mustard seeds", 508, 26, 28, 36, "ingredient", "india", true, true, 5),
            F("Garam Masala", "Warm Indian whole-spice blend", 379, 11, 45, 15, "ingredient", "india", true, true, 5),
            F("Chicken Masala", "Spiced Indian chicken curry masala blend", 340, 11, 48, 12, "ingredient", "india", true, true, 10),
            F("Biryani Masala", "Fragrant whole-spice biryani seasoning", 360, 10, 48, 14, "ingredient", "india", true, true, 10),
            F("Sambar Powder", "Roasted lentil and coriander spice powder", 350, 14, 52, 10, "ingredient", "india", true, true, 10),
            F("Pav Bhaji Masala", "Savory Mumbai vegetable spice blend", 345, 11, 50, 11, "ingredient", "india", true, true, 10),
            F("Chaat Masala", "Tangy amchoor and black salt spice mix", 210, 5, 42, 2, "ingredient", "india", true, true, 5),
            F("Ginger (Adrak)", "Fresh peeled ginger root", 80, 2, 18, 1, "ingredient", "india", true, true, 10),
            F("Garlic (Lehsun)", "Fresh peeled garlic cloves", 149, 6, 33, 1, "ingredient", "india", true, true, 10),
            F("Ginger-Garlic Paste", "Blended fresh ginger and garlic paste", 96, 4, 20, 0, "ingredient", "india", true, true, 15),
            F("Curry Leaves (Kadi Patta)", "Fresh aromatic South Indian curry leaves", 108, 6, 19, 1, "ingredient", "india", true, true, 5),
            F("Fresh Coriander Leaves (Dhania)", "Chopped fresh cilantro leaves", 23, 2, 4, 1, "ingredient", "india", true, true, 15),
            F("Mint Leaves (Pudina)", "Fresh cooling mint leaves", 44, 3, 8, 1, "ingredient", "india", true, true, 15),
            F("Tamarind (Imli)", "Seedless tangy tamarind pulp", 239, 3, 63, 1, "ingredient", "india", true, true, 15),
            F("Lemon Juice", "Fresh squeezed nimbu juice", 22, 0, 7, 0, "ingredient", "india", true, true, 15),
            F("Kasuri Methi (Dried Fenugreek)", "Crushed aromatic dried methi leaves", 323, 23, 58, 6, "ingredient", "india", true, true, 3),
            F("Black Pepper (Kali Mirch)", "Crushed whole black peppercorns", 251, 10, 64, 3, "ingredient", "india", true, true, 3),
            F("Salt (Iodized / Rock Salt)", "Table or pink rock salt", 0, 0, 0, 0, "ingredient", "india", true, true, 5),
            F("Tomato Puree", "Smooth concentrated cooking tomato puree", 38, 2, 9, 0, "ingredient", "india", true, true, 50),
            F("Unsweetened Cocoa Powder", "Pure unsweetened cocoa powder", 228, 20, 58, 14, "ingredient", "international", true, true, 10),

            // 2. Indian Cooking Oils, Fats, Nuts & Seeds (20)
            F("Sunflower Oil", "Refined neutral Indian cooking oil", 884, 0, 0, 100, "fat", "india", true, true, 10),
            F("Groundnut / Peanut Oil", "Cold-pressed or refined peanut cooking oil", 884, 0, 0, 100, "fat", "india", true, true, 10),
            F("Mustard Oil (Kachi Ghani)", "Pungent cold-pressed mustard cooking oil", 884, 0, 0, 100, "fat", "india", true, true, 10),
            F("Coconut Oil", "Virgin cold-pressed coconut oil", 862, 0, 0, 100, "fat", "india", true, true, 10),
            F("Extra Virgin Olive Oil", "Cold-pressed olive oil", 884, 0, 0, 100, "fat", "international", true, true, 10),
            F("Sesame Oil (Til Oil)", "Traditional South Indian gingelly oil", 884, 0, 0, 100, "fat", "india", true, true, 10),
            F("Desi Ghee", "Pure clarified cow or buffalo butter", 900, 0, 0, 100, "fat", "india", true, false, 10),
            F("Amul Butter", "Salted Indian dairy table butter", 717, 1, 0, 81, "fat", "india", true, false, 10),
            F("Salted Butter", "Creamy dairy table butter", 717, 1, 0, 81, "fat", "international", true, false, 10),
            F("Almonds (Badam)", "Raw or dry-roasted California/Indian almonds", 579, 21, 22, 50, "fat", "india", true, true, 20),
            F("Cashews (Kaju)", "Whole raw or roasted cashew nuts", 553, 18, 30, 44, "fat", "india", true, true, 20),
            F("Walnuts (Akhrot)", "Omega-3 rich walnut halves", 654, 15, 14, 65, "fat", "india", true, true, 20),
            F("Pistachios (Pista)", "Unsalted roasted pistachio kernels", 562, 20, 28, 45, "fat", "india", true, true, 20),
            F("Natural Peanut Butter", "Unsweetened 100% roasted peanut butter", 588, 25, 20, 50, "fat", "international", true, true, 32),
            F("Chia Seeds", "High-fiber omega-3 chia seeds", 486, 17, 42, 31, "fat", "international", true, true, 15),
            F("Flax Seeds (Alsi)", "Roasted flaxseeds rich in omega-3", 534, 18, 29, 42, "fat", "india", true, true, 15),
            F("Pumpkin Seeds", "Roasted green pepitas", 559, 30, 11, 49, "fat", "international", true, true, 20),
            F("Sunflower Seeds", "Shelled roasted sunflower seeds", 584, 21, 20, 51, "fat", "international", true, true, 20),
            F("Avocado", "Fresh creamy avocado", 160, 2, 9, 15, "fat", "international", true, true, 100),
            F("Grated Fresh Coconut", "Fresh grated white coconut kernel", 354, 3, 15, 33, "fat", "india", true, true, 30),

            // 3. Dairy & Beverages (16)
            F("Curd / Dahi (Plain)", "Fresh Indian curd for meals or marination", 61, 4, 5, 3, "dairy", "india", true, false, 100),
            F("Hung Curd (Chakka Dahi)", "Thick strained curd high in protein", 98, 9, 4, 5, "dairy", "india", true, false, 100),
            F("Greek Yogurt (Plain)", "Strained thick high-protein yogurt", 73, 10, 4, 2, "dairy", "international", true, false, 150),
            F("Full Cream Milk", "Rich whole buffalo or cow milk", 86, 4, 5, 6, "dairy", "india", true, false, 250),
            F("Toned Milk", "3% fat everyday Indian cow milk", 58, 3, 5, 3, "dairy", "india", true, false, 250),
            F("Double Toned Milk", "Light 1.5% fat toned milk", 46, 3, 5, 2, "dairy", "india", true, false, 250),
            F("Skim Milk", "Fat-free cow milk", 35, 3, 5, 0, "dairy", "international", true, false, 250),
            F("Paneer (Raw)", "Fresh uncapped dairy cottage cheese", 265, 18, 3, 21, "dairy", "india", true, false, 100),
            F("Malai Paneer", "Rich creamy full-fat paneer", 296, 17, 3, 24, "dairy", "india", true, false, 100),
            F("Low-Fat Paneer", "Skim-milk high-protein paneer", 180, 22, 4, 8, "protein", "india", true, false, 100),
            F("Firm Tofu", "Pressed soy cottage cheese", 144, 17, 3, 8, "protein", "international", true, true, 100),
            F("Cheese Slice / Cube (Amul)", "Processed cheddar cheese cube or slice", 320, 20, 2, 26, "dairy", "india", true, false, 25),
            F("Mozzarella Cheese", "Shredded mozzarella cheese", 280, 22, 3, 20, "dairy", "international", true, false, 30),
            F("Buttermilk (Chaas)", "Spiced churned yogurt drink", 28, 2, 3, 1, "dairy", "india", true, false, 250),
            F("Sweet Lassi", "Chilled yogurt lassi drink", 82, 3, 12, 2, "dairy", "india", true, false, 250),
            F("Fresh Coconut Water", "Natural tender coconut water", 19, 1, 4, 0, "dairy", "india", true, true, 250),
            F("Unsweetened Soy Milk", "Plant-based fortified soy drink", 33, 3, 1, 2, "dairy", "international", true, true, 250),
            F("Filter Coffee (With Milk)", "South Indian decoction coffee with toned milk", 48, 2, 6, 2, "dairy", "india", true, false, 150),
            F("Masala Chai (With Milk)", "Indian spiced milk tea", 42, 2, 6, 1, "dairy", "india", true, false, 150),

            // 4. Indian Vegetables & Fruits (38)
            F("Onion (Pyaz)", "Fresh red cooking onion", 40, 1, 9, 0, "vegetable", "india", true, true, 75),
            F("Tomato (Tamatar)", "Fresh ripe red tomato", 18, 1, 4, 0, "vegetable", "india", true, true, 100),
            F("Potato (Aloo)", "Fresh raw or boiled potato", 77, 2, 17, 0, "vegetable", "india", true, true, 150),
            F("Sweet Potato (Shakarkandi)", "Boiled or roasted sweet potato", 86, 2, 20, 0, "vegetable", "india", true, true, 150),
            F("Capsicum (Shimla Mirch)", "Green or red bell pepper", 26, 1, 6, 0, "vegetable", "india", true, true, 100),
            F("Carrot (Gajar)", "Fresh crunchy carrot", 41, 1, 10, 0, "vegetable", "india", true, true, 80),
            F("Beetroot (Chukandar)", "Fresh or boiled red beetroot", 43, 2, 10, 0, "vegetable", "india", true, true, 80),
            F("Cabbage (Patta Gobi)", "Shredded fresh cabbage", 25, 1, 6, 0, "vegetable", "india", true, true, 100),
            F("Cauliflower (Phool Gobi)", "Fresh white gobi florets", 25, 2, 5, 0, "vegetable", "india", true, true, 120),
            F("Brinjal / Eggplant (Baingan)", "Purple baingan for bharta or curry", 25, 1, 6, 0, "vegetable", "india", true, true, 120),
            F("Okra / Bhindi", "Fresh sliced lady finger", 33, 2, 7, 0, "vegetable", "india", true, true, 100),
            F("Bottle Gourd (Lauki / Sorakaya)", "Light low-calorie doodhi squash", 14, 1, 3, 0, "vegetable", "india", true, true, 150),
            F("Ridge Gourd (Turai / Beerakaya)", "Tender green ridge gourd", 20, 1, 4, 0, "vegetable", "india", true, true, 150),
            F("Bitter Gourd (Karela)", "Fresh sliced bitter gourd", 17, 1, 4, 0, "vegetable", "india", true, true, 100),
            F("Drumstick (Moringa / Munakkaya)", "Nutrient-rich sambar drumsticks", 37, 2, 9, 0, "vegetable", "india", true, true, 80),
            F("Spinach (Palak)", "Fresh green spinach leaves", 23, 3, 4, 0, "vegetable", "india", true, true, 100),
            F("Fenugreek Leaves (Methi)", "Fresh green methi leaves", 49, 4, 6, 1, "vegetable", "india", true, true, 80),
            F("Green Peas (Matar)", "Fresh or boiled sweet green peas", 81, 5, 14, 0, "vegetable", "india", true, true, 80),
            F("Cucumber (Kheera)", "Crisp salad cucumber", 15, 1, 4, 0, "vegetable", "india", true, true, 120),
            F("French Beans", "Fresh chopped green string beans", 31, 2, 7, 0, "vegetable", "india", true, true, 100),
            F("Pumpkin (Kaddu)", "Yellow Indian cooking pumpkin", 26, 1, 7, 0, "vegetable", "india", true, true, 120),
            F("Radish (Mooli)", "Fresh white radish", 16, 1, 3, 0, "vegetable", "india", true, true, 100),
            F("Broccoli", "Steamed green broccoli florets", 34, 3, 7, 0, "vegetable", "international", true, true, 100),
            F("Mushroom (Button)", "Sliced fresh mushrooms", 22, 3, 3, 0, "vegetable", "international", true, true, 100),
            F("Sweet Corn Kernels", "Boiled golden sweet corn", 86, 3, 19, 1, "vegetable", "international", true, true, 80),
            F("Banana (Robusta)", "Fresh ripe everyday banana", 89, 1, 23, 0, "fruit", "india", true, true, 120),
            F("Banana (Yelakki)", "Small sweet South Indian banana", 110, 1, 27, 0, "fruit", "india", true, true, 70),
            F("Apple", "Fresh crisp apple", 52, 0, 14, 0, "fruit", "international", true, true, 150),
            F("Mango (Alphonso / Kesar)", "Sweet fresh ripe Indian mango", 60, 1, 15, 0, "fruit", "india", true, true, 150),
            F("Papaya", "Fresh ripe diced papaya", 43, 0, 11, 0, "fruit", "india", true, true, 150),
            F("Watermelon", "Refreshing low-calorie watermelon", 30, 1, 8, 0, "fruit", "india", true, true, 200),
            F("Pomegranate (Anar)", "Ruby pomegranate arils", 83, 2, 19, 1, "fruit", "india", true, true, 100),
            F("Guava (Amrood)", "High-fiber fresh guava", 68, 3, 14, 1, "fruit", "india", true, true, 120),
            F("Orange", "Fresh peeled orange segments", 47, 1, 12, 0, "fruit", "international", true, true, 130),
            F("Grapes (Green / Black)", "Fresh seedless Indian grapes", 69, 1, 18, 0, "fruit", "india", true, true, 120),
            F("Pineapple", "Fresh diced juicy pineapple", 50, 1, 13, 0, "fruit", "india", true, true, 150),
            F("Muskmelon (Kharbuja)", "Sweet summer cantaloupe melon", 34, 1, 8, 0, "fruit", "india", true, true, 180),
            F("Medjool Dates (Khajoor)", "Natural energy dates", 277, 2, 75, 0, "fruit", "international", true, true, 30),

            // 5. Indian Grains, Flours, Batters & Breads (42)
            F("Whole Wheat Atta", "Chakki fresh whole wheat flour", 341, 12, 71, 2, "carb", "india", true, true, 50),
            F("High-Protein Atta (Multi-grain)", "Soy-chana fortified whole wheat atta", 355, 19, 59, 4, "carb", "india", true, true, 50),
            F("Besan (Gram Flour)", "Stone-ground Bengal gram flour", 387, 22, 58, 7, "carb", "india", true, true, 40),
            F("Rava / Sooji (Semolina)", "Coarse durum wheat semolina", 360, 13, 73, 1, "carb", "india", true, true, 50),
            F("Maida (Refined Flour)", "Fine refined wheat flour", 364, 10, 76, 1, "carb", "india", true, true, 50),
            F("Rice Flour (Chawal Atta)", "Fine milled raw rice flour", 366, 6, 80, 1, "carb", "india", true, true, 50),
            F("Ragi Flour (Nachni)", "Finger millet calcium-rich flour", 336, 7, 72, 2, "carb", "india", true, true, 50),
            F("Jowar Flour (Sorghum)", "Gluten-free jowar millet flour", 349, 10, 72, 3, "carb", "india", true, true, 50),
            F("Bajra Flour (Pearl Millet)", "Warm winter pearl millet flour", 361, 11, 67, 5, "carb", "india", true, true, 50),
            F("Raw Basmati Rice", "Uncooked long-grain basmati rice", 356, 7, 79, 1, "carb", "india", true, true, 75),
            F("Raw Sona Masoori Rice", "Uncooked everyday South Indian rice", 352, 7, 78, 1, "carb", "india", true, true, 75),
            F("Cooked White Rice", "Steamed white basmati or sona masoori rice", 130, 3, 28, 0, "carb", "india", true, true, 150),
            F("Cooked Brown Rice", "Whole-grain steamed brown rice", 112, 3, 24, 1, "carb", "international", true, true, 150),
            F("Jeera Rice", "Fragrant cumin-tempered basmati rice", 162, 3, 29, 4, "indian", "india", true, true, 180),
            F("Plain Wheat Roti / Chapati", "Home-style tawa wheat chapati", 264, 9, 52, 2, "carb", "india", true, true, 40),
            F("Ghee Roti", "Wheat chapati brushed with desi ghee", 295, 8, 49, 7, "carb", "india", true, false, 45),
            F("Phulka (Oil-Free Puff Roti)", "Flame-puffed oil-free wheat roti", 248, 9, 50, 1, "carb", "india", true, true, 35),
            F("Plain Wheat Paratha", "Pan-griddled layered wheat paratha", 310, 8, 46, 11, "indian", "india", true, false, 70),
            F("Aloo Paratha", "Spiced potato stuffed wheat paratha", 275, 6, 42, 9, "indian", "india", true, false, 120),
            F("Paneer Paratha", "Protein-rich stuffed paneer paratha", 290, 11, 36, 11, "indian", "india", true, false, 130),
            F("Plain Dosa", "Crispy fermented rice-urad crepe", 168, 4, 29, 4, "indian", "india", true, true, 100),
            F("Masala Dosa", "Rice crepe stuffed with spiced potato masala", 192, 4, 31, 6, "indian", "india", true, true, 150),
            F("Egg Dosa", "Crispy dosa topped with cracked whole egg", 198, 9, 24, 7, "indian", "india", false, false, 140),
            F("Idli", "Steamed fermented rice and urad dal cake", 146, 5, 30, 0, "indian", "india", true, true, 80),
            F("Rava Idli", "Steamed semolina and curd idli", 165, 5, 29, 3, "indian", "india", true, false, 90),
            F("Medu Vada", "Crispy fried urad dal lentil donut", 285, 9, 32, 14, "indian", "india", true, true, 60),
            F("Rava Upma", "Savory semolina breakfast porridge", 144, 4, 24, 4, "indian", "india", true, true, 150),
            F("Poha", "Flattened rice cooked with onions and peanuts", 158, 3, 28, 4, "indian", "india", true, true, 150),
            F("Pesarattu (Moong Dosa)", "Green moong protein dosa", 155, 9, 24, 3, "indian", "india", true, true, 120),
            F("Uttapam (Onion Tomato)", "Thick savory rice-lentil pancake", 174, 5, 31, 3, "indian", "india", true, true, 140),
            F("Dosa / Idli Batter (Raw)", "Fresh wet fermented rice-urad batter", 132, 4, 26, 1, "carb", "india", true, true, 100),
            F("Rolled Oats", "Whole grain rolled oats", 389, 17, 66, 7, "carb", "international", true, true, 50),
            F("Masala Oats (Cooked)", "Savory vegetable cooked oats", 92, 3, 15, 2, "indian", "india", true, true, 200),
            F("Puffed Rice (Murmura)", "Light crunchy puffed rice", 380, 7, 86, 1, "carb", "india", true, true, 30),
            F("Cornflakes", "Crisp toasted golden cornflakes", 378, 7, 84, 1, "carb", "international", true, true, 40),
            F("Muesli (No Added Sugar)", "Multigrain oats, fruit and nut cereal", 365, 11, 64, 7, "carb", "international", true, true, 50),
            F("Whole Wheat Bread", "Wholemeal brown sandwich bread", 247, 11, 43, 3, "carb", "international", true, true, 60),
            F("White Bread", "Soft refined milk sandwich bread", 266, 9, 49, 3, "carb", "international", true, false, 60),
            F("Pav / Bun (Ladi Pav)", "Soft Mumbai bakery dinner roll", 272, 8, 52, 3, "carb", "india", true, false, 50),
            F("Daliya (Broken Wheat)", "Cooked cracked wheat porridge", 118, 4, 24, 1, "carb", "india", true, true, 180),
            F("Cooked Quinoa", "High-protein cooked quinoa", 120, 4, 21, 2, "carb", "international", true, true, 150),
            F("Honey", "Pure blossom honey", 304, 0, 82, 0, "carb", "india", true, false, 15),
            F("Jaggery (Gur)", "Unrefined sugarcane jaggery", 383, 0, 96, 0, "carb", "india", true, true, 15),

            // 6. Indian Dals, Legumes & Chutneys (28)
            F("Split Yellow Moong Dal (Raw)", "Dry split yellow mung lentils", 348, 24, 60, 1, "protein", "india", true, true, 50),
            F("Yellow Moong Dal (Cooked / Air-Fried)", "Cooked or crispy air-fried yellow moong dal", 195, 13, 32, 2, "indian", "india", true, true, 100),
            F("Moong Dal (Cooked)", "Light boiled yellow split moong dal", 105, 7, 19, 1, "indian", "india", true, true, 150),
            F("Green Moong (Whole Raw)", "Whole dry green mung beans", 347, 24, 63, 1, "protein", "india", true, true, 50),
            F("Sprouted Moong Salad", "Fresh green moong sprouts with lemon", 86, 7, 14, 0, "indian", "india", true, true, 120),
            F("Toor / Arhar Dal (Raw)", "Dry yellow split pigeon peas", 335, 22, 58, 2, "protein", "india", true, true, 50),
            F("Toor Dal (Cooked)", "Home-cooked spiced toor dal", 116, 7, 20, 1, "indian", "india", true, true, 150),
            F("Masoor Dal (Raw)", "Dry red split lentils", 343, 25, 59, 1, "protein", "india", true, true, 50),
            F("Masoor Dal (Cooked)", "Cooked red lentil tadka", 112, 8, 18, 1, "indian", "india", true, true, 150),
            F("Chana Dal (Raw)", "Dry split Bengal gram", 360, 21, 60, 5, "protein", "india", true, true, 50),
            F("Chana Dal (Cooked)", "Cooked split chana dal", 142, 8, 23, 2, "indian", "india", true, true, 150),
            F("Urad Dal (Raw)", "Dry black gram split lentils", 341, 25, 59, 1, "protein", "india", true, true, 50),
            F("Rajma (Raw Dry)", "Dry red kidney beans", 333, 23, 60, 1, "protein", "india", true, true, 50),
            F("Rajma (Kidney Bean Curry)", "North Indian red kidney bean curry", 127, 7, 21, 2, "indian", "india", true, true, 180),
            F("Kabuli Chana (Raw Dry)", "Dry white chickpeas", 364, 19, 61, 6, "protein", "india", true, true, 50),
            F("Chole (Chickpea Curry)", "Spiced Kabuli chana masala", 148, 7, 22, 4, "indian", "india", true, true, 180),
            F("Kala Chana (Raw Dry)", "Dry black desi chickpeas", 360, 20, 61, 5, "protein", "india", true, true, 50),
            F("Kala Chana (Boiled)", "Boiled black chickpeas", 164, 9, 27, 3, "indian", "india", true, true, 100),
            F("Roasted Chana (Phutana)", "Crunchy dry-roasted chickpeas", 369, 20, 58, 6, "protein", "india", true, true, 40),
            F("Raw Peanuts (Mungfali)", "Raw unsalted groundnuts", 567, 26, 16, 49, "fat", "india", true, true, 30),
            F("Roasted Peanuts", "Dry-roasted crunchy peanuts", 587, 24, 21, 50, "fat", "india", true, true, 30),
            F("Peanut Chutney", "South Indian roasted peanut chutney", 290, 10, 14, 22, "indian", "india", true, true, 40),
            F("Coconut Chutney", "Fresh coconut and roasted gram chutney", 215, 4, 11, 18, "indian", "india", true, true, 40),
            F("Tomato Chutney", "Tangy South Indian onion-tomato chutney", 95, 2, 12, 4, "indian", "india", true, true, 40),
            F("Mint-Coriander Chutney", "Fresh green pudina dhania chutney", 48, 2, 9, 1, "indian", "india", true, true, 30),
            F("Sambar", "South Indian lentil and vegetable stew", 68, 3, 11, 1, "indian", "india", true, true, 150),
            F("Rasam", "Spiced tamarind pepper broth", 32, 1, 6, 1, "indian", "india", true, true, 150),
            F("Dal Tadka", "Tempered yellow lentils with jeera and garlic", 132, 6, 17, 4, "indian", "india", true, true, 180),
            F("Dal Fry", "Rich onion-tomato pan-tempered dal", 145, 7, 18, 5, "indian", "india", true, true, 180),
            F("Dal Makhani", "Creamy slow-cooked black urad lentils", 178, 7, 18, 9, "indian", "india", true, false, 180),
            F("Soya Chunks (Dry)", "High-protein defatted soya nuggets", 345, 52, 33, 1, "protein", "india", true, true, 40),
            F("Besan Chilla", "Savory high-protein gram flour pancake", 188, 10, 25, 5, "indian", "india", true, true, 100),

            // 7. Indian Non-Veg, Eggs, Seafood & Popular Meals (32)
            F("Whole Egg (Raw)", "Fresh raw whole chicken egg", 143, 13, 1, 10, "protein", "international", false, false, 50),
            F("Boiled Eggs", "Whole hard-boiled chicken eggs", 155, 13, 1, 11, "protein", "international", false, false, 100),
            F("Egg Whites", "Pure boiled or raw egg whites", 52, 11, 1, 0, "protein", "international", false, false, 120),
            F("Egg Omelette", "2-egg pan omelette with onion and chilli", 172, 12, 2, 13, "indian", "india", false, false, 110),
            F("Egg Bhurji", "Indian spiced scrambled eggs", 162, 11, 4, 11, "indian", "india", false, false, 120),
            F("Egg Curry", "Boiled eggs simmered in onion-tomato masala", 154, 9, 6, 10, "indian", "india", false, false, 180),
            F("Chicken Breast (Raw)", "Raw skinless boneless chicken breast", 120, 23, 0, 3, "protein", "international", false, false, 150),
            F("Chicken Breast (Cooked / Air-Fried)", "Lean air-fried or pan-grilled chicken breast", 165, 31, 0, 4, "protein", "international", false, false, 150),
            F("Chicken Leg / Drumstick (Raw)", "Raw chicken drumstick meat", 136, 20, 0, 6, "protein", "india", false, false, 130),
            F("Chicken Leg / Drumstick (Air-Fried)", "Crispy air-fried spiced chicken drumstick", 172, 24, 1, 8, "protein", "india", false, false, 120),
            F("Chicken Thigh (Boneless)", "Grilled juicy boneless chicken thigh", 195, 25, 0, 10, "protein", "international", false, false, 150),
            F("Chicken Neck", "Slow-cooked or curry chicken neck", 195, 19, 0, 13, "protein", "india", false, false, 100),
            F("Chicken Keema (Cooked)", "Lean spiced minced chicken", 178, 25, 2, 8, "protein", "india", false, false, 150),
            F("Chicken Curry (Homemade)", "Home-style spiced chicken gravy", 168, 17, 5, 9, "indian", "india", false, false, 200),
            F("Chicken Tikka", "Tandoor-roasted marinated chicken chunks", 160, 27, 3, 4, "protein", "india", false, false, 150),
            F("Tandoori Chicken", "Char-grilled bone-in spiced chicken", 175, 25, 2, 7, "indian", "india", false, false, 180),
            F("Chicken Biryani", "Aromatic spiced basmati rice with chicken", 182, 12, 20, 6, "indian", "india", false, false, 250),
            F("Egg Biryani", "Spiced basmati biryani with boiled eggs", 166, 8, 22, 5, "indian", "india", false, false, 250),
            F("Veg Pulao", "Mildly spiced mixed vegetable basmati pulao", 142, 3, 25, 3, "indian", "india", true, true, 220),
            F("Mutton Curry", "Slow-cooked spiced goat meat curry", 215, 16, 4, 15, "indian", "india", false, false, 200),
            F("Rohu Fish (Curry / Grilled)", "Freshwater Rohu fish steak", 128, 22, 0, 4, "protein", "india", false, false, 150),
            F("Pomfret Fish (Grilled)", "Coastal pomfret pan-fried or grilled", 148, 21, 0, 7, "protein", "india", false, false, 150),
            F("Grilled Prawns (Jhinga)", "High-protein spiced shrimp / prawns", 99, 24, 0, 1, "protein", "india", false, false, 120),
            F("Whey Protein Scoop (Isolate)", "Fast-digesting whey protein isolate powder", 370, 84, 4, 2, "protein", "international", true, false, 30),
            F("Whey Protein Concentrate", "Standard whey protein supplement", 390, 76, 9, 6, "protein", "international", true, false, 32),
            F("Paneer Tikka", "Charred spiced tandoori paneer cubes", 225, 15, 6, 16, "indian", "india", true, false, 150),
            F("Palak Paneer", "Spinach gravy with soft paneer cubes", 165, 9, 6, 12, "indian", "india", true, false, 180),
            F("Paneer Bhurji", "Scrambled spiced cottage cheese", 215, 14, 5, 16, "indian", "india", true, false, 150),
            F("Moong Dal Khichdi", "Warm rice and moong dal comfort bowl", 122, 5, 21, 2, "indian", "india", true, true, 200),
            F("Curd Rice", "Tempered South Indian yogurt rice", 125, 4, 21, 3, "indian", "india", true, false, 200),
            F("Makhana (Roasted Fox Nuts)", "Dry-roasted crunchy lotus seeds", 347, 10, 77, 0, "carb", "india", true, true, 30),
            F("Roasted Chana + Peanut Mix", "High-protein Indian trail snack", 455, 22, 42, 23, "protein", "india", true, true, 40),
            F("Dark Chocolate (70%+)", "Rich dark cocoa squares", 598, 8, 46, 43, "fat", "international", true, true, 15),

            // 8. Additional Regional Indian Meals & Spices (20)
            F("Ragi Dosa", "Nutritious finger millet breakfast dosa", 162, 5, 28, 3, "indian", "india", true, true, 100),
            F("Neer Dosa", "Soft watery Mangalorean rice crepe", 135, 3, 27, 2, "indian", "india", true, true, 90),
            F("Appam", "Fermented rice hopper with soft center", 152, 3, 30, 2, "indian", "india", true, true, 90),
            F("Idiyappam (String Hoppers)", "Steamed rice flour noodle cakes", 148, 3, 32, 1, "indian", "india", true, true, 100),
            F("Dahi Vada", "Lentil fritters soaked in spiced yogurt", 175, 6, 22, 7, "indian", "india", true, false, 150),
            F("Aloo Gobi", "Home-style spiced potato and cauliflower sabzi", 98, 3, 14, 4, "indian", "india", true, true, 150),
            F("Bhindi Masala", "Pan-fried spiced okra with onions", 88, 2, 10, 4, "indian", "india", true, true, 150),
            F("Baingan Bharta", "Smoky roasted eggplant mash with tomato", 82, 2, 9, 4, "indian", "india", true, true, 150),
            F("Lauki Chana Dal Sabzi", "Light bottle gourd and chana dal curry", 76, 4, 11, 2, "indian", "india", true, true, 180),
            F("Matar Paneer", "Spiced green peas and paneer curry", 172, 9, 10, 11, "indian", "india", true, false, 180),
            F("Kadai Paneer", "Bell pepper and paneer spiced tomato gravy", 198, 10, 8, 14, "indian", "india", true, false, 180),
            F("Butter Naan", "Tandoor-baked leavened flatbread with butter", 315, 9, 51, 9, "indian", "india", true, false, 90),
            F("Amritsari Kulcha", "Stuffed baked North Indian flatbread", 298, 8, 47, 9, "indian", "india", true, false, 120),
            F("Chole Bhature", "Spiced chickpeas with fried fluffy bhatura", 285, 7, 36, 13, "indian", "india", true, false, 250),
            F("Pav Bhaji", "Buttered pav served with spiced mashed veggies", 215, 5, 29, 9, "indian", "india", true, false, 250),
            F("Vada Pav", "Spiced potato batata vada in ladi pav", 268, 6, 40, 10, "indian", "india", true, true, 130),
            F("Samosa (Punjabi Aloo)", "Crispy fried spiced potato pastry", 262, 5, 32, 13, "indian", "india", true, true, 85),
            F("Cardamom (Elaichi)", "Fragrant green cardamom pods", 311, 11, 68, 7, "ingredient", "india", true, true, 2),
            F("Cinnamon (Dalchini)", "Sweet warm cinnamon bark spice", 247, 4, 81, 1, "ingredient", "india", true, true, 3),
            F("Asafoetida (Hing)", "Aromatic tadka digestive spice", 297, 4, 68, 1, "ingredient", "india", true, true, 1)
        };

        var existingByName = context.FoodItems
            .Where(f => f.CreatedByUserId == null)
            .ToList()
            .GroupBy(f => f.Name.Trim(), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

        foreach (var seedFood in foodCatalog)
        {
            var key = seedFood.Name.Trim();
            if (existingByName.TryGetValue(key, out var existing))
            {
                // Upsert metadata/macros idempotently so existing DB rows stay accurate
                existing.Description = seedFood.Description;
                existing.CaloriesPer100g = seedFood.CaloriesPer100g;
                existing.ProteinPer100g = seedFood.ProteinPer100g;
                existing.CarbsPer100g = seedFood.CarbsPer100g;
                existing.FatPer100g = seedFood.FatPer100g;
                existing.Category = seedFood.Category;
                existing.Origin = seedFood.Origin;
                existing.IsVegetarian = seedFood.IsVegetarian;
                existing.IsVegan = seedFood.IsVegan;
                existing.ServingSizeDefault = seedFood.ServingSizeDefault;
                existing.LastModifiedOn = DateTime.UtcNow;
            }
            else
            {
                context.FoodItems.Add(seedFood);
                existingByName[key] = seedFood;
            }
        }

        var exerciseCatalog = new[]
        {
            // Chest
            new Exercise { Name = "Barbell Bench Press", Category = "chest", TargetMuscles = "Pectorals, Anterior Deltoids, Triceps", EquipmentNeeded = "Barbell, Flat Bench", Instructions = "Lower barbell with control to mid-chest, keep scapulae retracted, and press up.", SafetyNotes = "Use safety pins or spotter.", SafetyConsiderations = "Keep wrists stacked over forearms.", Alternatives = "Dumbbell Bench Press", AlternativeExercises = "Dumbbell Bench Press, Machine Chest Press", MetValue = 5.0, TargetReps = "6-10", TargetSets = "3-4", DefaultUnit = "kg", DisplayOrder = 1, IsActive = true },
            new Exercise { Name = "Incline Dumbbell Press", Category = "chest", TargetMuscles = "Upper Pectorals, Anterior Deltoids, Triceps", EquipmentNeeded = "Dumbbells, 30-Degree Incline Bench", Instructions = "Set bench to 30 degrees, lower dumbbells to upper chest with elbows at ~45 degrees, and press.", SafetyNotes = "Keep shoulder blades retracted.", SafetyConsiderations = "2-second eccentric tempo.", Alternatives = "Incline Barbell Press", AlternativeExercises = "Incline Machine Press", MetValue = 5.0, TargetReps = "8-12", TargetSets = "3-4", DefaultUnit = "kg", DisplayOrder = 2, IsActive = true },
            new Exercise { Name = "Incline Barbell Press", Category = "chest", TargetMuscles = "Upper Pectorals, Triceps", EquipmentNeeded = "Barbell, Incline Bench", Instructions = "Lower bar cleanly to upper chest below collarbone and press smoothly.", SafetyNotes = "Keep upper back tight.", SafetyConsiderations = "Avoid bouncing off chest.", Alternatives = "Incline Dumbbell Press", AlternativeExercises = "Smith Incline Press", MetValue = 5.2, TargetReps = "6-10", TargetSets = "3-4", DefaultUnit = "kg", DisplayOrder = 3, IsActive = true },
            new Exercise { Name = "Cable Chest Fly", Category = "chest", TargetMuscles = "Pectorals", EquipmentNeeded = "Dual Cable Stack", Instructions = "Bring handles together in a wide hug arc with slight elbow bend.", SafetyNotes = "Control stretch behind torso.", SafetyConsiderations = "Do not let shoulders roll forward.", Alternatives = "Pec Deck Fly", AlternativeExercises = "Dumbbell Fly", MetValue = 3.8, TargetReps = "12-15", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 4, IsActive = true },
            new Exercise { Name = "Pec Deck Machine Fly", Category = "chest", TargetMuscles = "Pectorals", EquipmentNeeded = "Pec Deck Machine", Instructions = "Drive forearms together cleanly while keeping chest tall.", SafetyNotes = "Adjust seat height to mid-chest.", SafetyConsiderations = "Smooth 1-second squeeze.", Alternatives = "Cable Chest Fly", AlternativeExercises = "Push-Ups", MetValue = 3.5, TargetReps = "12-15", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 5, IsActive = true },
            new Exercise { Name = "Push-Ups", Category = "chest", TargetMuscles = "Pectorals, Triceps, Core", EquipmentNeeded = "Bodyweight", Instructions = "Lower chest toward floor with rigid plank torso and press cleanly.", SafetyNotes = "Keep elbows ~45 degrees.", SafetyConsiderations = "Avoid sagging hips.", Alternatives = "Incline Push-Ups", AlternativeExercises = "Dumbbell Press", MetValue = 4.2, TargetReps = "10-20", TargetSets = "3", DefaultUnit = "reps", DisplayOrder = 6, IsActive = true },

            // Back
            new Exercise { Name = "Chest-Supported V-Grip T-Bar Row", Category = "back", TargetMuscles = "Mid-Back, Lats, Rhomboids, Rear Delts", EquipmentNeeded = "Chest-Supported T-Bar Machine, V-Grip", Instructions = "Brace chest on pad, drive elbows back pulling V-grip to lower ribs.", SafetyNotes = "Keep lower back neutral.", SafetyConsiderations = "Control full scapular stretch.", Alternatives = "Seated Cable Row", AlternativeExercises = "Bent-Over Barbell Row", MetValue = 5.0, TargetReps = "8-12", TargetSets = "3-4", DefaultUnit = "kg", DisplayOrder = 7, IsActive = true },
            new Exercise { Name = "Lat Pulldown", Category = "back", TargetMuscles = "Latissimus Dorsi, Biceps", EquipmentNeeded = "Cable Lat Pulldown", Instructions = "Pull bar toward upper chest by driving elbows down.", SafetyNotes = "Avoid swinging torso backward.", SafetyConsiderations = "Full scapular elevation at top.", Alternatives = "Pull-Ups", AlternativeExercises = "Assisted Pull-Up", MetValue = 4.5, TargetReps = "10-12", TargetSets = "3-4", DefaultUnit = "kg", DisplayOrder = 8, IsActive = true },
            new Exercise { Name = "Pull-Ups", Category = "back", TargetMuscles = "Latissimus Dorsi, Biceps, Rhomboids", EquipmentNeeded = "Pull-Up Bar", Instructions = "Start from dead hang, pull chest toward bar, and lower under control.", SafetyNotes = "Control descent.", SafetyConsiderations = "Depress shoulders before pulling.", Alternatives = "Lat Pulldown", AlternativeExercises = "Inverted Row", MetValue = 5.5, TargetReps = "6-12", TargetSets = "3-4", DefaultUnit = "reps", DisplayOrder = 9, IsActive = true },
            new Exercise { Name = "Conventional Deadlift", Category = "back", TargetMuscles = "Hamstrings, Glutes, Erectors, Lats", EquipmentNeeded = "Barbell", Instructions = "Hinge at hips with bar over mid-foot, engage lats, and drive hips through.", SafetyNotes = "Keep lumbar spine neutral.", SafetyConsiderations = "Reset brace between reps.", Alternatives = "Romanian Deadlift", AlternativeExercises = "Trap Bar Deadlift", MetValue = 6.5, TargetReps = "5-8", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 10, IsActive = true },
            new Exercise { Name = "Seated Cable Row", Category = "back", TargetMuscles = "Mid-Back, Lats, Rear Delts", EquipmentNeeded = "Cable Row Machine", Instructions = "Sit tall and pull handle to stomach while squeezing shoulder blades.", SafetyNotes = "Avoid rounding lumbar spine.", SafetyConsiderations = "Control return stretch.", Alternatives = "Chest-Supported T-Bar Row", AlternativeExercises = "Single-Arm Dumbbell Row", MetValue = 4.5, TargetReps = "10-12", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 11, IsActive = true },
            new Exercise { Name = "Single-Arm Dumbbell Row", Category = "back", TargetMuscles = "Lats, Rhomboids", EquipmentNeeded = "Dumbbell, Flat Bench", Instructions = "Brace one hand on bench and sweep dumbbell toward hip pocket.", SafetyNotes = "Keep torso parallel.", SafetyConsiderations = "Avoid twisting spine.", Alternatives = "Single-Arm Cable Row", AlternativeExercises = "T-Bar Row", MetValue = 4.5, TargetReps = "8-12", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 12, IsActive = true },

            // Shoulders
            new Exercise { Name = "Overhead Dumbbell Press", Category = "shoulders", TargetMuscles = "Deltoids, Triceps", EquipmentNeeded = "Dumbbells", Instructions = "Press dumbbells overhead from shoulder height with braced ribs.", SafetyNotes = "Avoid lower-back hyperextension.", SafetyConsiderations = "Keep elbows slightly forward.", Alternatives = "Barbell Overhead Press", AlternativeExercises = "Machine Shoulder Press", MetValue = 4.5, TargetReps = "8-12", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 13, IsActive = true },
            new Exercise { Name = "Barbell Overhead Press", Category = "shoulders", TargetMuscles = "Anterior & Medial Delts, Triceps", EquipmentNeeded = "Barbell", Instructions = "Press barbell vertically overhead and lock out over mid-foot.", SafetyNotes = "Squeeze glutes to protect lower back.", SafetyConsiderations = "Keep bar path close to face.", Alternatives = "Overhead Dumbbell Press", AlternativeExercises = "Landmine Press", MetValue = 4.8, TargetReps = "6-10", TargetSets = "3-4", DefaultUnit = "kg", DisplayOrder = 14, IsActive = true },
            new Exercise { Name = "Dumbbell Lateral Raise", Category = "shoulders", TargetMuscles = "Lateral Deltoids", EquipmentNeeded = "Dumbbells", Instructions = "Raise dumbbells slightly forward of torso plane to shoulder height.", SafetyNotes = "Do not shrug traps.", SafetyConsiderations = "Lead with elbows.", Alternatives = "Cable Lateral Raise", AlternativeExercises = "Machine Lateral Raise", MetValue = 3.5, TargetReps = "12-15", TargetSets = "3-4", DefaultUnit = "kg", DisplayOrder = 15, IsActive = true },
            new Exercise { Name = "Cable Lateral Raise", Category = "shoulders", TargetMuscles = "Lateral Deltoids", EquipmentNeeded = "Single-Arm Cable", Instructions = "Set pulley at wrist height and sweep arm out smoothly.", SafetyNotes = "Maintain constant tension.", SafetyConsiderations = "Keep torso upright.", Alternatives = "Dumbbell Lateral Raise", AlternativeExercises = "Machine Lateral Raise", MetValue = 3.5, TargetReps = "12-15", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 16, IsActive = true },
            new Exercise { Name = "Rope Face Pull", Category = "shoulders", TargetMuscles = "Rear Delts, External Rotators, Mid-Traps", EquipmentNeeded = "Cable Machine, Rope", Instructions = "Pull rope toward forehead while externally rotating forearms.", SafetyNotes = "Use controlled light-to-moderate load.", SafetyConsiderations = "Keep elbows high.", Alternatives = "Reverse Pec Deck", AlternativeExercises = "Bent-Over Rear Delt Fly", MetValue = 3.2, TargetReps = "12-15", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 17, IsActive = true },
            new Exercise { Name = "Reverse Pec Deck Fly", Category = "shoulders", TargetMuscles = "Posterior Deltoids", EquipmentNeeded = "Pec Deck Machine", Instructions = "Sweep arms back in a wide arc squeezing rear delts.", SafetyNotes = "Avoid shrugging.", SafetyConsiderations = "Keep chest against pad.", Alternatives = "Rope Face Pull", AlternativeExercises = "Dumbbell Rear Delt Fly", MetValue = 3.2, TargetReps = "12-15", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 18, IsActive = true },

            // Biceps
            new Exercise { Name = "Bayesian Curl", Category = "biceps", TargetMuscles = "Biceps Brachii (Long Head)", EquipmentNeeded = "Single-Arm Low Cable", Instructions = "Step forward of low pulley and curl smoothly from stretched bottom.", SafetyNotes = "Keep shoulder stable.", SafetyConsiderations = "2-second eccentric stretch.", Alternatives = "Incline Dumbbell Curl", AlternativeExercises = "Preacher Curl", MetValue = 3.5, TargetReps = "10-15", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 19, IsActive = true },
            new Exercise { Name = "Dumbbell Bicep Curl", Category = "biceps", TargetMuscles = "Biceps Brachii, Brachialis", EquipmentNeeded = "Dumbbells", Instructions = "Pin elbows near sides and curl with full bottom extension.", SafetyNotes = "Avoid swinging torso.", SafetyConsiderations = "Control lowering phase.", Alternatives = "EZ-Bar Curl", AlternativeExercises = "Cable Curl", MetValue = 3.5, TargetReps = "10-15", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 20, IsActive = true },
            new Exercise { Name = "Incline Dumbbell Curl", Category = "biceps", TargetMuscles = "Biceps Long Head", EquipmentNeeded = "Dumbbells, 45-Degree Bench", Instructions = "Let arms hang straight behind torso and curl without swinging elbows forward.", SafetyNotes = "Keep shoulders pinned to bench.", SafetyConsiderations = "Smooth full extension.", Alternatives = "Bayesian Curl", AlternativeExercises = "Hammer Curl", MetValue = 3.5, TargetReps = "10-12", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 21, IsActive = true },
            new Exercise { Name = "Hammer Curl", Category = "biceps", TargetMuscles = "Brachialis, Brachioradialis, Biceps", EquipmentNeeded = "Dumbbells", Instructions = "Curl with neutral palms-in grip.", SafetyNotes = "Control eccentric.", SafetyConsiderations = "Keep wrists neutral.", Alternatives = "Rope Cable Hammer Curl", AlternativeExercises = "Cross-Body Hammer Curl", MetValue = 3.5, TargetReps = "10-12", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 22, IsActive = true },
            new Exercise { Name = "EZ-Bar Preacher Curl", Category = "biceps", TargetMuscles = "Biceps Brachii (Short Head)", EquipmentNeeded = "EZ-Bar, Preacher Bench", Instructions = "Rest upper arms on pad and curl smoothly through full range.", SafetyNotes = "Do not hyperextend elbows at bottom.", SafetyConsiderations = "Keep triceps pressed into pad.", Alternatives = "Machine Preacher Curl", AlternativeExercises = "Concentration Curl", MetValue = 3.4, TargetReps = "8-12", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 23, IsActive = true },

            // Triceps
            new Exercise { Name = "Tricep Rope Pushdown", Category = "triceps", TargetMuscles = "Triceps Brachii", EquipmentNeeded = "Cable Machine, Rope", Instructions = "Keep upper arms fixed at sides and extend forearms fully.", SafetyNotes = "Avoid rolling shoulders forward.", SafetyConsiderations = "Control return.", Alternatives = "Straight-Bar Pushdown", AlternativeExercises = "Skull Crushers", MetValue = 3.5, TargetReps = "10-15", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 24, IsActive = true },
            new Exercise { Name = "Overhead Cable Tricep Extension", Category = "triceps", TargetMuscles = "Triceps Long Head", EquipmentNeeded = "Cable Machine, Rope", Instructions = "Face away from pulley and extend forearms overhead from deep stretch.", SafetyNotes = "Keep elbows pointing forward.", SafetyConsiderations = "Brace core.", Alternatives = "Overhead Dumbbell Extension", AlternativeExercises = "Skull Crushers", MetValue = 3.5, TargetReps = "10-15", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 25, IsActive = true },
            new Exercise { Name = "EZ-Bar Skull Crushers", Category = "triceps", TargetMuscles = "Triceps (All Heads)", EquipmentNeeded = "EZ-Bar, Flat Bench", Instructions = "Lower bar just behind forehead and extend elbows cleanly.", SafetyNotes = "Use controlled weight to protect elbows.", SafetyConsiderations = "Angle upper arms slightly back.", Alternatives = "Dumbbell Skull Crushers", AlternativeExercises = "Overhead Cable Extension", MetValue = 3.8, TargetReps = "8-12", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 26, IsActive = true },
            new Exercise { Name = "Close-Grip Bench Press", Category = "triceps", TargetMuscles = "Triceps, Anterior Delts, Chest", EquipmentNeeded = "Barbell, Flat Bench", Instructions = "Grip shoulder-width, tuck elbows near sides, and press explosively.", SafetyNotes = "Keep wrists neutral.", SafetyConsiderations = "Use safety pins.", Alternatives = "Weighted Tricep Dips", AlternativeExercises = "Diamond Push-Ups", MetValue = 4.5, TargetReps = "6-10", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 27, IsActive = true },
            new Exercise { Name = "Parallel Bar Dips", Category = "triceps", TargetMuscles = "Triceps, Lower Pectorals", EquipmentNeeded = "Dip Station", Instructions = "Keep torso upright for triceps bias, descend to 90 degrees, and press.", SafetyNotes = "Avoid excessive shoulder dip.", SafetyConsiderations = "Control bottom depth.", Alternatives = "Assisted Dip Machine", AlternativeExercises = "Close-Grip Bench Press", MetValue = 5.0, TargetReps = "8-12", TargetSets = "3", DefaultUnit = "reps", DisplayOrder = 28, IsActive = true },

            // Legs & Glutes
            new Exercise { Name = "Barbell Back Squat", Category = "legs", TargetMuscles = "Quadriceps, Glutes, Core", EquipmentNeeded = "Barbell, Squat Rack", Instructions = "Brace core, squat until thighs are parallel or below, and drive up.", SafetyNotes = "Set rack safety bars.", SafetyConsiderations = "Track knees over toes.", Alternatives = "Machine Squat", AlternativeExercises = "Leg Press", MetValue = 6.0, TargetReps = "6-10", TargetSets = "3-4", DefaultUnit = "kg", DisplayOrder = 29, IsActive = true },
            new Exercise { Name = "Machine Squat", Category = "legs", TargetMuscles = "Quadriceps, Glutes", EquipmentNeeded = "Hack / Pendulum Squat", Instructions = "Descend to deep knee flexion with flat heels and drive smoothly.", SafetyNotes = "Engage safety stops.", SafetyConsiderations = "Keep lower back pressed to pad.", Alternatives = "Barbell Back Squat", AlternativeExercises = "Leg Press", MetValue = 6.0, TargetReps = "8-12", TargetSets = "3-4", DefaultUnit = "kg", DisplayOrder = 30, IsActive = true },
            new Exercise { Name = "45-Degree Leg Press", Category = "legs", TargetMuscles = "Quadriceps, Glutes", EquipmentNeeded = "Leg Press Sled", Instructions = "Lower sled smoothly until knees approach chest without lifting pelvis.", SafetyNotes = "Never lock knees aggressively.", SafetyConsiderations = "Keep tailbone planted on seat.", Alternatives = "Machine Squat", AlternativeExercises = "Goblet Squat", MetValue = 5.2, TargetReps = "10-15", TargetSets = "3-4", DefaultUnit = "kg", DisplayOrder = 31, IsActive = true },
            new Exercise { Name = "Bulgarian Split Squat", Category = "legs", TargetMuscles = "Quadriceps, Glutes", EquipmentNeeded = "Dumbbells, Bench", Instructions = "Elevate rear foot, drop back knee cleanly, and drive through front heel.", SafetyNotes = "Use light dumbbells until balanced.", SafetyConsiderations = "Keep front shin stable.", Alternatives = "Walking Lunges", AlternativeExercises = "Step-Ups", MetValue = 5.0, TargetReps = "8-12", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 32, IsActive = true },
            new Exercise { Name = "Leg Extension", Category = "legs", TargetMuscles = "Quadriceps", EquipmentNeeded = "Leg Extension Machine", Instructions = "Extend knees cleanly to full lockout and lower over 2 seconds.", SafetyNotes = "Align knee joint with machine pivot.", SafetyConsiderations = "Avoid jerking start.", Alternatives = "Sissy Squat", AlternativeExercises = "Goblet Squat", MetValue = 3.8, TargetReps = "12-15", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 33, IsActive = true },
            new Exercise { Name = "Seated Leg Curl", Category = "legs", TargetMuscles = "Hamstrings", EquipmentNeeded = "Seated Leg Curl Machine", Instructions = "Curl pad smoothly under seat squeezing hamstrings.", SafetyNotes = "Secure thigh pad snugly.", SafetyConsiderations = "Control eccentric stretch.", Alternatives = "Lying Leg Curl", AlternativeExercises = "Romanian Deadlift", MetValue = 3.8, TargetReps = "10-15", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 34, IsActive = true },
            new Exercise { Name = "Romanian Deadlift", Category = "glutes", TargetMuscles = "Glutes, Hamstrings", EquipmentNeeded = "Barbell or Dumbbells", Instructions = "Push hips straight back with soft knees and drive hips forward.", SafetyNotes = "Keep bar close to legs.", SafetyConsiderations = "Stop before lower back rounds.", Alternatives = "Barbell Hip Thrust", AlternativeExercises = "Good Morning", MetValue = 5.0, TargetReps = "8-12", TargetSets = "3-4", DefaultUnit = "kg", DisplayOrder = 35, IsActive = true },
            new Exercise { Name = "Barbell Hip Thrust", Category = "glutes", TargetMuscles = "Gluteus Maximus, Hamstrings", EquipmentNeeded = "Barbell, Bench, Pad", Instructions = "Drive through heels to full hip extension squeezing glutes at top.", SafetyNotes = "Keep ribs tucked and chin neutral.", SafetyConsiderations = "Avoid overarching lumbar.", Alternatives = "Glute Bridge", AlternativeExercises = "Romanian Deadlift", MetValue = 4.8, TargetReps = "8-12", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 36, IsActive = true },
            new Exercise { Name = "Standing Calf Raise", Category = "legs", TargetMuscles = "Gastrocnemius, Soleus", EquipmentNeeded = "Calf Raise Machine", Instructions = "Pause 2 seconds in full bottom stretch and press onto balls of feet.", SafetyNotes = "Avoid bouncing off bottom.", SafetyConsiderations = "Full ankle range of motion.", Alternatives = "Seated Calf Raise", AlternativeExercises = "Leg Press Calf Raise", MetValue = 3.0, TargetReps = "12-20", TargetSets = "3-4", DefaultUnit = "kg", DisplayOrder = 37, IsActive = true },

            // Core & Cardio
            new Exercise { Name = "Forearm Plank", Category = "abs", TargetMuscles = "Rectus Abdominis, Core", EquipmentNeeded = "Bodyweight", Instructions = "Hold rigid line from head to heels while bracing abs and glutes.", SafetyNotes = "Stop if lower back sags.", SafetyConsiderations = "Breathe steadily.", Alternatives = "Dead Bug", AlternativeExercises = "Ab Wheel Rollout", MetValue = 3.8, TargetReps = "45-60s", TargetSets = "3", DefaultUnit = "seconds", DisplayOrder = 38, IsActive = true },
            new Exercise { Name = "Hanging Leg Raise", Category = "abs", TargetMuscles = "Lower Abs, Hip Flexors", EquipmentNeeded = "Pull-Up Bar", Instructions = "Curl pelvis upward bringing knees or toes toward bar without swinging.", SafetyNotes = "Control descent.", SafetyConsiderations = "Use straps if grip fatigues.", Alternatives = "Captain's Chair Raise", AlternativeExercises = "Reverse Crunch", MetValue = 4.0, TargetReps = "10-15", TargetSets = "3", DefaultUnit = "reps", DisplayOrder = 39, IsActive = true },
            new Exercise { Name = "Cable Rope Crunch", Category = "abs", TargetMuscles = "Rectus Abdominis", EquipmentNeeded = "Cable Machine, Rope", Instructions = "Kneel and flex spine downward bringing ribs toward pelvis.", SafetyNotes = "Do not hinge only at hips.", SafetyConsiderations = "Keep rope anchored beside head.", Alternatives = "Weighted Decline Crunch", AlternativeExercises = "Machine Crunch", MetValue = 3.5, TargetReps = "12-15", TargetSets = "3", DefaultUnit = "kg", DisplayOrder = 40, IsActive = true },
            new Exercise { Name = "Treadmill / Outdoor Running", Category = "cardio", TargetMuscles = "Cardiovascular, Legs", EquipmentNeeded = "Treadmill or Track", Instructions = "Maintain upright posture and steady aerobic cadence.", SafetyNotes = "Warm up 5 minutes first.", SafetyConsiderations = "Supportive footwear.", Alternatives = "Stationary Cycling", AlternativeExercises = "Brisk Incline Walk", MetValue = 8.5, TargetReps = "20-30m", TargetSets = "1", DefaultUnit = "minutes", DisplayOrder = 41, IsActive = true },
            new Exercise { Name = "Brisk Incline Treadmill Walk", Category = "cardio", TargetMuscles = "Cardiovascular, Glutes, Calves", EquipmentNeeded = "Treadmill", Instructions = "Walk at 6-10% incline at 5.0-5.8 km/h without holding handrails.", SafetyNotes = "Keep upright posture.", SafetyConsiderations = "Great low-impact fat-loss cardio.", Alternatives = "Rowing Machine", AlternativeExercises = "Stationary Bike", MetValue = 5.5, TargetReps = "20-30m", TargetSets = "1", DefaultUnit = "minutes", DisplayOrder = 42, IsActive = true }
        };

        var existingExercises = context.Exercises.Select(e => e.Name).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var missingExercises = exerciseCatalog.Where(e => !existingExercises.Contains(e.Name)).ToList();
        if (missingExercises.Count > 0)
        {
            context.Exercises.AddRange(missingExercises);
        }

        context.SaveChanges();
    }
}
