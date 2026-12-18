# AI BUILD SPECIFICATION: 200 KENYAN SEED ACCOUNTS, IMAGES & POSTS

## 1. GOAL & INSTRUCTIONS FOR THE AI
You are tasked with generating a realistic, fully populated seed dataset and automated seeding script (Supabase / PostgreSQL / JSON) for a social & dating app centered around **Theophilux**.

Generate **exactly 200 unique Kenyan user accounts** (100 Male, 100 Female) with:
1. All **Required**, **Recommended**, and **18+ Dating (Optional)** fields populated.
2. **Realistic Kenyan facial profile pictures** and gallery photos matched to each user's gender.
3. **Interconnected social graphs** (every user follows at least 5 people and joins at least 1 class).
4. **2 to 4 realistic social media posts per user** (~500–600 total posts with text, photo posts, captions, timestamps, likes, and comments using natural Kenyan English, Swahili, and Sheng).

---

## 2. USER PROFILE SCHEMA (STRICT RULES)

### A. Required Fields (App will fail without these)
* `id`: UUID (`usr_001` to `usr_200`)
* `email`: Lowercase, **NO dots (`.`)** before `@` (e.g., `briankiprop24@gmail.com`)
* `password`: Strong mock password (e.g., `Brip@2026!`)
* `username`: Unique handle without spaces (e.g., `briankiprop`)
* `display_name`: Natural full name or nickname (e.g., `Brian Kiprop` or `Shiku Kamau`)
* `date_of_birth`: `YYYY-MM-DD` (Randomly between `1998-01-01` and `2008-12-31`, giving ages **18 to 28** as of December 2026)
* `is_13_plus`: `true` | `is_18_plus`: `true` (calculated from DOB)
* `county`: Randomly assigned from real Kenyan counties (e.g., `Mombasa`, `Kilifi`, `Nairobi`, `Kiambu`, `Kisumu`, `Nakuru`, `Uasin Gishu`, `Machakos`, `Kericho`, `Kakamega`, `Nyeri`, `Meru`, `Kwale`, `Kisii`, `Bungoma`)
* `relation_to_theophilux`: MUST be exactly one of these **20 options**:
  1. `Best Friend`
  2. `Crush`
  3. `Classmate`
  4. `Childhood Friend`
  5. `Roommate`
  6. `Work Colleague`
  7. `Business Partner`
  8. `Study Partner`
  9. `Gym Partner`
  10. `Gaming Buddy`
  11. `Football Teammate`
  12. `Neighbor`
  13. `Cousin`
  14. `Family Friend`
  15. `Friend from Campus`
  16. `Older Mentor`
  17. `Music Collaborator`
  18. `Studio Client`
  19. `Online Mutual`
  20. `Just Met / Fan`

### B. Recommended Fields
* `profile_pic_url`: Gender-matched realistic Kenyan face URL (see Section 3 below)
* `bio`: Short, authentic Kenyan bio (1–2 lines)
* `phone_number`: Random Kenyan format (`+2547XXXXXXXX` or `+2541XXXXXXXX`)
* `whatsapp_number`: Same as `phone_number` (or secondary Kenyan number)
* `contact_privacy`: Randomly `Private`, `Friends`, or `Everyone`
* `following_ids`: Array of **at least 5** valid user IDs from the 200 users (include `theophilux` on most accounts)
* `classes_joined`: Array of **at least 1** class from:
  * `GIS & Spatial Mapping 101`
  * `Graphic Design & Branding`
  * `Digital Marketing & Media`
  * `Introduction to Data Analysis`
  * `Music Production & Audio`
  * `Sports Science & Nutrition`
  * `Web & App Development`
  * `Business & Entrepreneurship`

### C. Optional 18+ Dating Fields (Enable for ~75% of users)
* `dating_enabled`: `true` / `false`
* `gender`: `Man` or `Woman`
* `interested_in`: `Women`, `Men`, or `Everyone`
* `looking_for`: One of `Relationship`, `Casual`, `Friends First`, `Not Sure`
* `photos`: Array of **2 to 6** gender-matched image URLs (first photo matches `profile_pic_url`)
* `headline`: **Max 80 characters** (witty/authentic opener)
* `about_me`: **Max 400 characters** (personality, hobbies, what they want)
* `interests`: Array of **up to 8** tags (e.g., `Football`, `Drill Music`, `Bongo Flava`, `Beach Walks`, `Thrifting`, `Coding`, `Photography`, `Nyama Choma`, `Hiking`, `Gaming`, `Cooking`, `Road Trips`, `Coffee`, `Movies`, `Fitness`)
* `age_range_min` / `age_range_max`: Realistic range between `18` and `30`
* `only_my_county`: `true` or `false`

---

## 3. IMAGE GENERATION & ASSIGNMENT STRATEGY

To ensure every single profile has a **realistic Kenyan face matching their gender** without broken links:

1. **Generate a reusable avatar pool** (e.g., 40 unique Kenyan Male portraits + 40 unique Kenyan Female portraits) using an image generation tool and host them in your Supabase/cloud storage bucket.
   * **Male Prompt Template:** *"Photorealistic candid portrait of a young Kenyan man in his early 20s, smiling naturally, wearing modern casual streetwear, warm natural daylight, authentic East African features, outdoor urban or coastal Kenya background, high quality."*
   * **Female Prompt Template:** *"Photorealistic candid portrait of a young Kenyan woman in her early 20s, smiling warmly, braids or natural hair, stylish modern casual outfit, golden hour daylight, authentic East African features, outdoor urban or coastal Kenya background, high quality."*
2. **Assign by Gender:** Map `male_01.jpg`–`male_40.jpg` to male users and `female_01.jpg`–`female_40.jpg` to female users for both `profile_pic_url` and dating `photos[]`.
3. **Fallback / Instant Prototype Mode:** If real generated assets are not yet uploaded to storage, use deterministic avatar URLs tagged by gender (e.g., `https://api.dicebear.com/9.x/adventurer/svg?seed={username}`) until the `.jpg` bucket URLs are wired in.

---

## 4. SOCIAL POSTS SCHEMA & CONTENT GUIDELINES

Generate **2 to 4 posts per user** (~500–600 total posts) so the app feed feels alive immediately on launch.

```json
{
  "post_id": "pst_0001",
  "author_id": "usr_001",
  "post_type": "photo",
  "caption": "Weekend vibes hapa coast! Nothing beats the Nyali breeze after a long week. 🌊🔥",
  "image_url": "https://your-bucket.supabase.co/storage/v1/object/public/posts/coast_sunset.jpg",
  "class_tag": null,
  "likes_count": 34,
  "liked_by_ids": ["usr_002", "usr_006", "usr_015"],
  "comments": [
    {
      "comment_id": "cmt_001",
      "author_id": "usr_002",
      "text": "Hiyo view ni kali sana! Enjoy bro 🔥",
      "created_at": "2026-12-16T18:20:00Z"
    }
  ],
  "created_at": "2026-12-16T17:45:00Z"
}
```

**Post Vibe Mix:**
* **40% Lifestyle & Campus:** Coffee runs, late-night study sessions, coastal sunsets, Nairobi traffic jokes, thrifting finds, weekend hangs.
* **30% Music, Sports & Culture:** Drill/Bongo Flava lyrics, football match reactions, eFootball/gaming wins, gym progress.
* **20% Class & Hustle:** Study group check-ins, graphic design previews, GIS maps, side-hustle updates.
* **10% Engagement / Questions:** *"Who's going to the beach this weekend?"*, *"Drop your top 3 Kenyan tracks right now."*

---

## 5. DATABASE TABLES (SUPABASE / POSTGRESQL SQL)

Run this SQL before inserting the 200 users:

```sql
CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  date_of_birth DATE NOT NULL,
  is_18_plus BOOLEAN GENERATED ALWAYS AS (age(CURRENT_DATE, date_of_birth) >= interval '18 years') STORED,
  county TEXT NOT NULL,
  relation_to_theophilux TEXT NOT NULL,
  profile_pic_url TEXT,
  bio TEXT,
  phone_number TEXT,
  whatsapp_number TEXT,
  contact_privacy TEXT DEFAULT 'Friends',
  dating_enabled BOOLEAN DEFAULT false,
  gender TEXT,
  interested_in TEXT,
  looking_for TEXT,
  photos TEXT[],
  headline VARCHAR(80),
  about_me VARCHAR(400),
  interests TEXT[],
  age_range_min INT,
  age_range_max INT,
  only_my_county BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE follows (
  follower_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,
  following_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,
  PRIMARY KEY (follower_id, following_id)
);

CREATE TABLE class_memberships (
  user_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,
  class_name TEXT NOT NULL,
  PRIMARY KEY (user_id, class_name)
);

CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  author_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,
  caption TEXT,
  image_url TEXT,
  likes_count INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  post_id TEXT REFERENCES posts(id) ON DELETE CASCADE,
  author_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

---

## 6. MASTER SEED LIST: ALL 200 KENYAN USERS (NO DOTS IN EMAIL)

| # | Name | Gender | Email | Phone | DOB | Relation | Password |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Brian Kiprop | M | briankiprop24@gmail.com | +254712345678 | 1999-04-12 | Best Friend | Brip@2026! |
| 2 | Wanjiku Kamau | F | wanjikukamau88@yahoo.com | +254722891034 | 2003-08-25 | Crush | Wanjiku#23 |
| 3 | Ochieng Otieno | M | ochiengotieno12@gmail.com | +254790112334 | 2000-02-19 | Classmate | Otieno!26 |
| 4 | Faith Chebet | F | faithchebet09@outlook.com | +254790442118 | 2005-01-14 | Classmate | Chebet!05 |
| 5 | Kevin Mwangi | M | kevinmwangi71@gmail.com | +254714556781 | 2001-07-08 | Football Teammate | Mwangi@25 |
| 6 | Aisha Hassan | F | aishahassan45@yahoo.com | +254701556789 | 2004-11-03 | Crush | Aisha_H22* |
| 7 | Dennis Mutua | M | dennismutua33@gmail.com | +254725663209 | 2000-06-19 | Gym Partner | Mutua$99 |
| 8 | Mercy Nyambura | F | mercynyambura19@gmail.com | +254112778901 | 2006-03-30 | Childhood Friend | Mercy@06! |
| 9 | Samuel Kiptoo | M | samuelkiptoo62@outlook.com | +254720331994 | 1998-09-14 | Older Mentor | Kiptoo#28 |
| 10 | Brenda Akinyi | F | brendaakinyi04@gmail.com | +254718223445 | 2002-09-10 | Work Colleague | Akinyi#24 |
| 11 | Collins Omondi | M | collinsomondi91@yahoo.com | +254729884312 | 1998-12-22 | Older Mentor | Omondi!98 |
| 12 | Esther Njeri | F | esthernjeri55@gmail.com | +254741228776 | 2007-04-05 | Neighbor | Njeri@19! |
| 13 | Victor Njoroge | M | victornjoroge17@gmail.com | +254716449201 | 2003-11-18 | Gaming Buddy | Njoroge$23 |
| 14 | Sharon Jepchirchir | F | sharonjepchirchir82@outlook.com | +254740119876 | 2007-05-17 | Neighbor | Shazzy_19 |
| 15 | Ian Barasa | M | ianbarasa40@gmail.com | +254715990432 | 2001-02-08 | Gaming Buddy | Barasa@25 |
| 16 | Beatrice Moraa | F | beatricemoraa27@yahoo.com | +254721334556 | 2004-07-28 | Study Partner | Moraa#2004 |
| 17 | Daniel Kimani | M | danielkimani66@gmail.com | +254728665112 | 1999-10-30 | Work Colleague | Kimani!27 |
| 18 | Grace Wambui | F | gracewambui14@gmail.com | +254795667889 | 2008-03-11 | Family Friend | Wambui!18 |
| 19 | Peter Kariuki | M | peterkariuki50@outlook.com | +254705883419 | 2002-01-23 | Roommate | Kariuki@24 |
| 20 | Fatuma Mohamed | F | fatumamohamed73@gmail.com | +254713992008 | 2005-08-16 | Crush | Fatuma#21* |
| 21 | Alvin Kipkemboi | M | alvinkipkemboi21@yahoo.com | +254708112334 | 2003-10-05 | Football Teammate | Alvin$23* |
| 22 | Lydia Adhiambo | F | lydiaadhiambo38@gmail.com | +254114556221 | 2000-12-19 | Cousin | Adhiambo_00 |
| 23 | George Maina | M | georgemaina95@gmail.com | +254723441778 | 1999-03-07 | Business Partner | Maina@99 |
| 24 | Purity Muthoni | F | puritymuthoni11@outlook.com | +254724778990 | 2005-06-02 | Crush | Purity@21! |
| 25 | Eric Onyango | M | ericonyango49@gmail.com | +254711445667 | 1999-11-29 | Business Partner | EricO#99 |
| 26 | Naomi Kerubo | F | naomikerubo63@yahoo.com | +254792889001 | 2002-04-15 | Friend from Campus | Kerubo!24 |
| 27 | Michael Musyoka | M | michaelmusyoka08@gmail.com | +254726552883 | 2004-02-11 | Classmate | Musyoka$22 |
| 28 | Joyce Wafula | F | joycewafula77@gmail.com | +254717339664 | 2006-07-24 | Study Partner | Wafula@20 |
| 29 | Kennedy Bett | M | kennedybett31@outlook.com | +254798114552 | 2000-05-09 | Gym Partner | Bett#2000 |
| 30 | Vivian Atieno | F | vivianatieno54@gmail.com | +254111667339 | 2003-12-01 | Crush | Atieno!23 |
| 31 | Joseph Macharia | M | josephmacharia16@yahoo.com | +254722448990 | 1998-08-21 | Older Mentor | Macharia_28 |
| 32 | Diana Kendi | F | dianakendi89@gmail.com | +254727334887 | 2006-09-21 | Childhood Friend | Kendi@06 |
| 33 | Patrick Wekesa | M | patrickwekesa42@gmail.com | +254710882441 | 2001-04-18 | Football Teammate | Wekesa#25 |
| 34 | Halima Omar | F | halimaomar25@outlook.com | +254703221665 | 2001-08-14 | Neighbor | Halima$25 |
| 35 | Stephen Gitau | M | stephengitau68@gmail.com | +254742553119 | 2004-10-12 | Gaming Buddy | Gitau!22 |
| 36 | Millicent Awuor | F | millicentawuor03@yahoo.com | +254791774662 | 2007-01-29 | Family Friend | Awuor@19 |
| 37 | David Rotich | M | davidrotich90@gmail.com | +254719226883 | 2000-11-05 | Work Colleague | Rotich#26 |
| 38 | Lucy Wangui | F | lucywangui37@gmail.com | +254725991334 | 2005-03-17 | Classmate | Wangui$21 |
| 39 | Benson Ouma | M | bensonouma52@outlook.com | +254706443771 | 1999-07-13 | Friend from Campus | Ouma!99 |
| 40 | Maureen Nyokabi | F | maureennyokabi18@gmail.com | +254714885229 | 2003-06-28 | Cousin | Nyokabi@23 |
| 41 | Felix Korir | M | felixkorir74@yahoo.com | +254719554332 | 2003-01-27 | Roommate | Korir#23! |
| 42 | Susan Mwende | F | susanmwende29@gmail.com | +254728117446 | 2008-05-04 | Neighbor | Mwende!18 |
| 43 | Charles Ng'ang'a | M | charlesnganga61@gmail.com | +254794662998 | 2002-08-19 | Best Friend | Nganga@24 |
| 44 | Irene Chepng'eno | F | irenechepngeno06@outlook.com | +254113224551 | 2004-12-09 | Study Partner | Chep#2004 |
| 45 | Anthony Simiyu | M | anthonysimiyu83@gmail.com | +254711779332 | 2001-09-25 | Gym Partner | Simiyu$25 |
| 46 | Carol Kemunto | F | carolkemunto47@yahoo.com | +254720886114 | 2006-02-14 | Crush | Kemunto!20 |
| 47 | Francis Ndegwa | M | francisndegwa22@gmail.com | +254709331667 | 1998-11-30 | Business Partner | Ndegwa@28 |
| 48 | Pauline Achieng | F | paulineachieng59@gmail.com | +254743558221 | 2003-04-22 | Work Colleague | Achieng#23 |
| 49 | Simon Langat | M | simonlangat15@outlook.com | +254724112995 | 2000-07-04 | Football Teammate | Langat!26 |
| 50 | Tabitha Syombua | F | tabithasyombua70@gmail.com | +254716664883 | 2005-10-16 | Family Friend | Syombua@21 |
| 51 | Evans Juma | M | evansjuma34@yahoo.com | +254796229441 | 2002-03-08 | Childhood Friend | Juma$2002 |
| 52 | Agnes Wairimu | F | agneswairimu86@gmail.com | +254721775339 | 2007-08-27 | Classmate | Wairimu#19 |
| 53 | John Karanja | M | johnkaranja41@gmail.com | +254702446118 | 1999-05-15 | Roommate | Karanja!27 |
| 54 | Sylvia Mwikali | F | sylviamwikali13@outlook.com | +254115883772 | 2004-01-31 | Crush | Mwikali@22 |
| 55 | Robert Odhiambo | M | robertodhiambo65@gmail.com | +254718332994 | 2001-12-12 | Gaming Buddy | Odhiambo#25 |
| 56 | Ruth Jerop | F | ruthjerop28@yahoo.com | +254729551667 | 2006-06-09 | Friend from Campus | Jerop!20 |
| 57 | Martin Kilonzo | M | martinkilonzo92@gmail.com | +254744118335 | 2000-03-21 | Work Colleague | Kilonzo@26 |
| 58 | Dorcas Nafula | F | dorcasnafula07@gmail.com | +254793667442 | 2003-09-14 | Study Partner | Nafula$23 |
| 59 | Paul Mbugua | M | paulmbugua53@outlook.com | +254726223889 | 1998-06-28 | Older Mentor | Mbugua#28 |
| 60 | Jackline Gesare | F | jacklinegesare78@gmail.com | +254712994551 | 2005-12-03 | Neighbor | Gesare!21 |
| 61 | James Cheruiyot | M | jamescheruiyot20@yahoo.com | +254707441226 | 2002-11-17 | Football Teammate | Cheruiyot@24 |
| 62 | Eunice Nduta | F | eunicenduta46@gmail.com | +254723889664 | 2007-02-25 | Cousin | Nduta#19 |
| 63 | Moses Okoth | M | mosesokoth81@gmail.com | +254715337112 | 1999-08-06 | Best Friend | Okoth!99 |
| 64 | Zipporah Kwamboka | F | zipporahkwamboka35@outlook.com | +254110772995 | 2004-04-19 | Family Friend | Kwamboka@22 |
| 65 | Harrison Mutinda | M | harrisonmutinda69@gmail.com | +254727554338 | 2001-01-10 | Business Partner | Mutinda$25 |
| 66 | Nancy Anyango | F | nancyanyango10@yahoo.com | +254797116882 | 2006-10-22 | Classmate | Anyango#20 |
| 67 | Nicholas Kiplagat | M | nicholaskiplagat57@gmail.com | +254704663449 | 2000-09-02 | Gym Partner | Kiplagat!26 |
| 68 | Rebecca Gathoni | F | rebeccagathoni23@gmail.com | +254745228771 | 2003-03-15 | Crush | Gathoni@23 |
| 69 | Bernard Makokha | M | bernardmakokha84@outlook.com | +254713881556 | 1999-12-27 | Work Colleague | Makokha#27 |
| 70 | Zainab Ali | F | zainabali48@gmail.com | +254722335994 | 2005-07-08 | Friend from Campus | Zainab!21 |
| 71 | Geoffrey Irungu | M | geoffreyirungu02@yahoo.com | +254799552118 | 2002-05-29 | Roommate | Irungu@24 |
| 72 | Catherine Aoko | F | catherineaoko75@gmail.com | +254717996443 | 2008-01-12 | Neighbor | Aoko#18 |
| 73 | Duncan Ruto | M | duncanruto39@gmail.com | +254728447229 | 2001-06-14 | Gaming Buddy | Ruto$25 |
| 74 | Annastacia Kalekye | F | annastaciakalekye64@outlook.com | +254112113667 | 2004-08-30 | Study Partner | Kalekye!22 |
| 75 | Amos Oloo | M | amosoloo17@gmail.com | +254708669331 | 1998-10-11 | Older Mentor | Oloo@28 |
| 76 | Sheila Chemutai | F | sheilachemutai93@yahoo.com | +254724221885 | 2006-01-04 | Childhood Friend | Chemutai#20 |
| 77 | Timothy Ndung'u | M | timothyndungu51@gmail.com | +254710774552 | 2000-04-26 | Football Teammate | Ndungu!26 |
| 78 | Margaret Nyaboke | F | margaretnyaboke26@gmail.com | +254746338996 | 2003-11-09 | Work Colleague | Nyaboke@23 |
| 79 | Edwin Wanyonyi | M | edwinwanyonyi80@outlook.com | +254791885441 | 2002-02-21 | Classmate | Wanyonyi#24 |
| 80 | Hellen Mugure | F | hellenmugure43@gmail.com | +254725442778 | 2005-09-18 | Family Friend | Mugure$21 |
| 81 | Fredrick Owuor | M | fredrickowuor19@yahoo.com | +254716119334 | 1999-01-05 | Business Partner | Owuor!99 |
| 82 | Lilian Nanjala | F | liliannanjala67@gmail.com | +254701667882 | 2007-06-13 | Neighbor | Nanjala@19 |
| 83 | Isaac Towett | M | isaactowett30@gmail.com | +254729334551 | 2001-10-28 | Gym Partner | Towett#25 |
| 84 | Rosemary Kavutha | F | rosemarykavutha56@outlook.com | +254114882119 | 2004-03-07 | Crush | Kavutha!22 |
| 85 | Lawrence Gichuhi | M | lawrencegichuhi05@gmail.com | +254714556993 | 2000-08-23 | Best Friend | Gichuhi@26 |
| 86 | Jane Akoth | F | janeakoth72@yahoo.com | +254720118446 | 2006-05-11 | Cousin | Akoth#20 |
| 87 | Alex Kosgei | M | alexkosgei88@gmail.com | +254795773228 | 2003-07-02 | Roommate | Kosgei$23 |
| 88 | Rahab Wanjiru | F | rahabwanjiru44@gmail.com | +254709445661 | 2005-04-29 | Study Partner | Wanjiru!21 |
| 89 | Gideon Onyancha | M | gideononyancha21@outlook.com | +254747992335 | 1998-07-16 | Older Mentor | Onyancha@28 |
| 90 | Miriam Mbinya | F | miriammbinya60@gmail.com | +254721661889 | 2002-12-08 | Friend from Campus | Mbinya#24 |
| 91 | Kelvin Kiprono | M | kelvinkiprono36@yahoo.com | +254718227443 | 2001-03-19 | Gaming Buddy | Kiprono!25 |
| 92 | Elizabeth Nekesa | F | elizabethnekesa94@gmail.com | +254726884117 | 2007-11-04 | Classmate | Nekesa@19 |
| 93 | Richard Mburu | M | richardmburu12@gmail.com | +254792339552 | 1999-06-22 | Work Colleague | Mburu#27 |
| 94 | Salome Adongo | F | salomeadongo58@outlook.com | +254111553886 | 2004-09-15 | Crush | Adongo$22 |
| 95 | Philip Kibet | M | philipkibet79@gmail.com | +254703117224 | 2000-01-29 | Football Teammate | Kibet!26 |
| 96 | Teresia Wangari | F | teresiawangari24@yahoo.com | +254723776991 | 2006-08-06 | Family Friend | Wangari@20 |
| 97 | Joshua Muli | M | joshuamuli47@gmail.com | +254712448335 | 2003-02-18 | Childhood Friend | Muli#23 |
| 98 | Cynthia Chelangat | F | cynthiachelangat01@gmail.com | +254748881669 | 2008-06-21 | Neighbor | Chelangat!18 |
| 99 | Boniface Waithaka | M | bonifacewaithaka63@outlook.com | +254798225447 | 2002-09-03 | Gym Partner | Waithaka@24 |
| 100 | Mariam Bakari | F | mariambakari85@gmail.com | +254727669112 | 2005-02-10 | Crush | Bakari#21 |
| 101 | Elijah Kipchumba | M | elijahkipchumba32@yahoo.com | +254715113884 | 1999-09-17 | Business Partner | Kipchumba$27 |
| 102 | Florence Apiyo | F | florenceapiyo71@gmail.com | +254705557339 | 2004-05-24 | Study Partner | Apiyo!22 |
| 103 | Sammy Kinyanjui | M | sammykinyanjui15@gmail.com | +254728991662 | 2001-07-31 | Roommate | Kinyanjui@25 |
| 104 | Winfred Ndinda | F | winfredndinda49@outlook.com | +254113446228 | 2006-12-15 | Friend from Campus | Ndinda#20 |
| 105 | Andrew Opio | M | andrewopio90@gmail.com | +254719778551 | 2000-10-08 | Work Colleague | Opio!26 |
| 106 | Beatrice Jeruto | F | beatricejeruto28@yahoo.com | +254724332994 | 2003-05-27 | Classmate | Jeruto@23 |
| 107 | Albert Mwita | M | albertmwita66@gmail.com | +254794664117 | 1998-04-14 | Older Mentor | Mwita#28 |
| 108 | Christine Nyawira | F | christinenyawira09@gmail.com | +254702119883 | 2007-09-09 | Neighbor | Nyawira$19 |
| 109 | Vincent Kipyegon | M | vincentkipyegon54@outlook.com | +254740553226 | 2002-06-01 | Best Friend | Kipyegon!24 |
| 110 | Monica Aluoch | F | monicaaluoch77@gmail.com | +254711887449 | 2005-11-22 | Cousin | Aluoch@21 |
| 111 | Thomas Ngugi | M | thomasngugi23@yahoo.com | +254722221775 | 2001-05-06 | Gaming Buddy | Ngugi#25 |
| 112 | Damaris Syokau | F | damarissyokau41@gmail.com | +254796668332 | 2004-02-28 | Family Friend | Syokau!22 |
| 113 | Gabriel Onyiso | M | gabrielonyiso82@gmail.com | +254716334998 | 1999-11-11 | Football Teammate | Onyiso@27 |
| 114 | Judith Chepkoech | F | judithchepkoech16@outlook.com | +254115779114 | 2006-04-03 | Crush | Chepkoech#20 |
| 115 | Mark Chege | M | markchege50@gmail.com | +254725112667 | 2000-12-20 | Work Colleague | Chege$26 |
| 116 | Priscillah Kerubo | F | priscillahkerubo73@yahoo.com | +254707885331 | 2003-08-12 | Study Partner | Kerubo!23 |
| 117 | Dominic Kioko | M | dominickioko37@gmail.com | +254741449778 | 2002-01-09 | Gym Partner | Kioko@24 |
| 118 | Felistas Wanja | F | felistaswanja95@gmail.com | +254729993224 | 2008-04-17 | Classmate | Wanja#18 |
| 119 | Jacob Omondi | M | jacobomondi11@outlook.com | +254713557661 | 1999-02-26 | Business Partner | Omondi!27 |
| 120 | Khadija Salim | F | khadijasalim62@gmail.com | +254793114889 | 2005-05-05 | Friend from Campus | Khadija@21 |
| 121 | Henry Kiptanui | M | henrykiptanui45@yahoo.com | +254720662335 | 2001-08-19 | Roommate | Kiptanui#25 |
| 122 | Everlyne Awino | F | everlyneawino29@gmail.com | +254706228772 | 2004-10-01 | Neighbor | Awino$22 |
| 123 | Nelson Gakuo | M | nelsongakuo80@gmail.com | +254742881446 | 2000-06-15 | Childhood Friend | Gakuo!26 |
| 124 | Josephine Nduku | F | josephinenduku04@outlook.com | +254110335991 | 2007-03-23 | Family Friend | Nduku@19 |
| 125 | Caleb Baraka | M | calebbaraka52@gmail.com | +254717779224 | 2003-10-14 | Gaming Buddy | Baraka#23 |
| 126 | Ann Wacera | F | annwacera76@yahoo.com | +254726443887 | 2006-07-07 | Crush | Wacera!20 |
| 127 | Stanley Kipngetich | M | stanleykipngetich33@gmail.com | +254797996551 | 1998-05-29 | Older Mentor | Stanley@28 |
| 128 | Rhoda Auma | F | rhodaauma68@gmail.com | +254704552119 | 2002-04-11 | Work Colleague | Auma#24 |
| 129 | Raymond Murithi | M | raymondmurithi19@outlook.com | +254723118664 | 2001-11-23 | Football Teammate | Murithi$25 |
| 130 | Gladys Bosibori | F | gladysbosibori84@gmail.com | +254710667338 | 2005-01-30 | Classmate | Bosibori!21 |
| 131 | Tobias Oduor | M | tobiasoduor40@yahoo.com | +254743224992 | 2000-02-07 | Best Friend | Oduor@26 |
| 132 | Milcah Wanjiku | F | milcahwanjiku72@gmail.com | +254799889445 | 2004-06-18 | Study Partner | Wanjiku#22 |
| 133 | Festus Kiplimo | M | festuskiplimo26@gmail.com | +254728331779 | 1999-10-04 | Business Partner | Kiplimo!27 |
| 134 | Stella Mumo | F | stellamumo55@outlook.com | +254112775221 | 2007-12-26 | Cousin | Mumo@19 |
| 135 | Kenneth Koech | M | kennethkoech08@gmail.com | +254714448886 | 2003-01-15 | Gym Partner | Koech#23 |
| 136 | Martha Akello | F | marthaakello91@yahoo.com | +254709992553 | 2006-09-28 | Friend from Campus | Akello$20 |
| 137 | Jeremiah Wanyama | M | jeremiahwanyama35@gmail.com | +254721556117 | 2002-07-10 | Roommate | Wanyama!24 |
| 138 | Hannah Nyaguthii | F | hannahnyaguthii64@gmail.com | +254744113669 | 2005-08-03 | Neighbor | Nyaguthii@21 |
| 139 | Oscar Otieno | M | oscarotieno14@outlook.com | +254791667224 | 2001-02-17 | Gaming Buddy | Otieno#25 |
| 140 | Saida Abdallah | F | saidaabdallah78@gmail.com | +254718339881 | 2004-11-29 | Crush | Saida!22 |
| 141 | Noah Kipkorir | M | noahkipkorir42@yahoo.com | +254727884556 | 2000-05-12 | Work Colleague | Kipkorir@26 |
| 142 | Emily Nthenya | F | emilynthenya87@gmail.com | +254701441993 | 2008-02-24 | Family Friend | Nthenya#18 |
| 143 | Silas Mwai | M | silasmwai20@gmail.com | +254745995337 | 1999-07-06 | Childhood Friend | Mwai$27 |
| 144 | Veronica Atieno | F | veronicaatieno59@outlook.com | +254114558772 | 2003-04-19 | Classmate | Atieno!23 |
| 145 | Mathew Sang | M | mathewsang70@gmail.com | +254712223118 | 2002-10-02 | Football Teammate | Sang@24 |
| 146 | Julia Muthoni | F | juliamuthoni31@yahoo.com | +254724776445 | 2006-03-14 | Study Partner | Muthoni#20 |
| 147 | Ibrahim Yusuf | M | ibrahimyusuf93@gmail.com | +254795339882 | 1998-03-27 | Older Mentor | Yusuf!28 |
| 148 | Caroline Kemunto | F | carolinekemunto46@gmail.com | +254708882559 | 2005-06-09 | Crush | Kemunto@21 |
| 149 | Hosea Kirui | M | hoseakirui18@outlook.com | +254746446113 | 2001-09-21 | Business Partner | Kirui#25 |
| 150 | Scholastica Ndunge | F | scholasticandunge61@gmail.com | +254729119776 | 2004-01-04 | Work Colleague | Ndunge$22 |
| 151 | Titus Ochieng | M | titusochieng27@yahoo.com | +254716663331 | 2000-11-16 | Gym Partner | Ochieng!26 |
| 152 | Beatrice Wambui | F | beatricewambui83@gmail.com | +254703227998 | 2007-05-29 | Neighbor | Wambui@19 |
| 153 | Leonard Biwott | M | leonardbiwott51@gmail.com | +254792881442 | 2003-12-11 | Roommate | Biwott#23 |
| 154 | Purity Adhiambo | F | purityadhiambo06@outlook.com | +254111445885 | 2006-08-23 | Friend from Campus | Adhiambo!20 |
| 155 | Geoffrey Njoroge | M | geoffreynjoroge74@gmail.com | +254722998229 | 1999-03-05 | Best Friend | Njoroge@27 |
| 156 | Racheal Jebet | F | rachealjebet38@yahoo.com | +254715552663 | 2002-05-18 | Cousin | Jebet#24 |
| 157 | Christopher Masinde | M | christophermasinde92@gmail.com | +254747116337 | 2001-12-30 | Gaming Buddy | Masinde$25 |
| 158 | Sarah Njoki | F | sarahnjoki15@gmail.com | +254798779991 | 2005-03-13 | Classmate | Njoki!21 |
| 159 | Solomon Mutiso | M | solomonmutiso69@outlook.com | +254725334554 | 2000-07-25 | Work Colleague | Mutiso@26 |
| 160 | Linda Nyambura | F | lindanyambura43@gmail.com | +254705887118 | 2004-04-08 | Crush | Nyambura#22 |
| 161 | Ronald Kipyego | M | ronaldkipyego22@yahoo.com | +254719441662 | 1998-01-20 | Older Mentor | Kipyego!28 |
| 162 | Philomena Awuor | F | philomenaawuor75@gmail.com | +254748995225 | 2007-07-02 | Family Friend | Awuor@19 |
| 163 | Julius Kamau | M | juliuskamau39@gmail.com | +254794558889 | 2003-06-14 | Football Teammate | Kamau#23 |
| 164 | Consolata Moraa | F | consolatamoraa81@outlook.com | +254113112443 | 2006-11-26 | Study Partner | Moraa$20 |
| 165 | Eugene Wekesa | M | eugenewekesa07@gmail.com | +254726776997 | 2002-08-08 | Childhood Friend | Wekesa!24 |
| 166 | Farida Juma | F | faridajuma53@yahoo.com | +254711339551 | 2005-10-21 | Neighbor | Farida@21 |
| 167 | Dickson Kipchoge | M | dicksonkipchoge86@gmail.com | +254702883114 | 1999-12-03 | Business Partner | Kipchoge#27 |
| 168 | Alice Wairimu | F | alicewairimu24@gmail.com | +254740447778 | 2004-08-15 | Friend from Campus | Wairimu!22 |
| 169 | Humphrey Ouma | M | humphreyouma60@outlook.com | +254796991332 | 2001-04-28 | Roommate | Ouma@25 |
| 170 | Loise Kwamboka | F | loisekwamboka13@gmail.com | +254723554886 | 2008-07-10 | Classmate | Kwamboka#18 |
| 171 | Allan Karanja | M | allankaranja48@yahoo.com | +254717118449 | 2000-03-23 | Gym Partner | Karanja$26 |
| 172 | Mercyline Achieng | F | mercylineachieng79@gmail.com | +254707772993 | 2003-09-05 | Crush | Mercyline!23 |
| 173 | Douglas Ruto | M | douglasruto34@gmail.com | +254741336557 | 2002-02-17 | Work Colleague | Ruto@24 |
| 174 | Cecilia Mwikali | F | ceciliamwikali67@outlook.com | +254115889111 | 2006-06-30 | Cousin | Mwikali#20 |
| 175 | Godfrey Wafula | M | godfreywafula21@gmail.com | +254728443774 | 1999-05-12 | Gaming Buddy | Wafula!27 |
| 176 | Naomi Wangui | F | naomiwangui56@yahoo.com | +254713997228 | 2005-12-24 | Family Friend | Wangui@21 |
| 177 | Abel Kiplagat | M | abelkiplagat90@gmail.com | +254793551882 | 2001-06-07 | Football Teammate | Kiplagat#25 |
| 178 | Janet Akoth | F | janetakoth12@gmail.com | +254706115446 | 2004-07-19 | Study Partner | Akoth$22 |
| 179 | Lawrence Mutua | M | lawrencemutua45@outlook.com | +254720778999 | 1998-08-01 | Older Mentor | Mutua!28 |
| 180 | Dorothy Chebet | F | dorothychebet88@gmail.com | +254742332553 | 2007-10-14 | Neighbor | Chebet@19 |
| 181 | Raphael Mwangi | M | raphaelmwangi30@yahoo.com | +254714886117 | 2003-03-26 | Best Friend | Mwangi#23 |
| 182 | Betty Gesare | F | bettygesare72@gmail.com | +254797449771 | 2006-02-08 | Classmate | Gesare!20 |
| 183 | Cornelius Okoth | M | corneliusokoth17@gmail.com | +254727993335 | 2000-09-20 | Business Partner | Okoth@26 |
| 184 | Hadija Mohamed | F | hadijamohamed54@outlook.com | +254110557889 | 2005-04-03 | Crush | Hadija#21 |
| 185 | Japheth Korir | M | japhethkorir82@gmail.com | +254704111443 | 2002-11-15 | Roommate | Korir$24 |
| 186 | Monicah Nduta | F | monicahnduta29@yahoo.com | +254721774997 | 2004-12-28 | Friend from Campus | Nduta!22 |
| 187 | Cyrus Macharia | M | cyrusmacharia65@gmail.com | +254743338551 | 1999-04-10 | Work Colleague | Macharia@27 |
| 188 | Jackline Anyango | F | jacklineanyango03@gmail.com | +254799882115 | 2007-01-22 | Childhood Friend | Anyango#19 |
| 189 | Hillary Langat | M | hillarylangat47@outlook.com | +254716446779 | 2001-10-05 | Gym Partner | Langat!25 |
| 190 | Peninah Syombua | F | peninahsyombua76@gmail.com | +254709999333 | 2006-01-17 | Family Friend | Syombua@20 |
| 191 | Wilfred Oloo | M | wilfredoloo25@yahoo.com | +254724553887 | 2000-08-30 | Gaming Buddy | Oloo#26 |
| 192 | Beatrice Nyokabi | F | beatricenyokabi68@gmail.com | +254744117441 | 2003-07-12 | Study Partner | Nyokabi$23 |
| 193 | Ezekiel Bett | M | ezekielbett11@gmail.com | +254791771995 | 1998-02-24 | Older Mentor | Bett!28 |
| 194 | Sharon Aoko | F | sharonaoko94@outlook.com | +254112335559 | 2005-09-08 | Neighbor | Aoko@21 |
| 195 | Morris Gitau | M | morrisgitau36@gmail.com | +254729889113 | 2002-03-20 | Football Teammate | Gitau#24 |
| 196 | Lydia Nafula | F | lydianafula58@yahoo.com | +254718443777 | 2004-06-02 | Cousin | Nafula!22 |
| 197 | Edwin Kiprop | M | edwinkiprop84@gmail.com | +254701997331 | 1999-08-14 | Work Colleague | Kiprop@27 |
| 198 | Grace Kavutha | F | gracekavutha20@gmail.com | +254745551885 | 2008-05-27 | Classmate | Kavutha#18 |
| 199 | Rogers Odhiambo | M | rogersodhiambo63@outlook.com | +254795115449 | 2001-01-09 | Business Partner | Odhiambo$25 |
| 200 | Amina Hassan | F | aminahassan49@gmail.com | +254722778993 | 2003-11-21 | Crush | Amina!23 |

---

## 7. EXECUTION PROMPT (PASTE THIS WITH THE DOC INTO YOUR AI)

> *"Using the exact schema, SQL tables, image assignment rules, post guidelines, and 200-user master table above, write a complete Node.js/TypeScript or Python seeding script that inserts all 200 profiles into my database, assigns each user a realistic gender-matched Kenyan profile photo URL, fills every required/recommended/18+ dating field, links at least 5 follows and 1 class per user, and generates 2–4 realistic Kenyan social media posts (with likes and comments) per user."*