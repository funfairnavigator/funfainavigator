INSERT INTO locations (location_id, location_name, category, description, x_coordinate, y_coordinate, access_level) VALUES
('A','Main Entrance','Entrance','The colourful gateway where every adventure begins.',160,700,'public'),
('B','Ticket Counter','Facility','Buy tickets and pick up your funfair map.',320,560,'public'),
('C','Ferris Wheel','Attraction','A giant wheel with sweeping views over the whole funfair.',700,220,'public'),
('D','Carousel','Attraction','A classic merry-go-round with painted horses.',380,840,'public'),
('E','Game Booth','Attraction','Play carnival games and win cuddly prizes.',620,600,'public'),
('F','Food Court','Food','Popcorn, drinks and snacks for hungry visitors.',920,420,'public'),
('G','Souvenir Shop','Shop','Take home a keepsake from the funfair.',660,880,'public'),
('H','Inventory Warehouse','Storage','Staff-only storage for tickets, prizes and supplies.',920,780,'staff'),
('I','First Aid Centre','Safety','Trained staff are ready to help with minor injuries.',1200,560,'public'),
('J','Exit Gate','Exit','Thank you for visiting! See you again soon.',1360,820,'public');

INSERT INTO paths (source_id, destination_id, distance, access_level) VALUES
('A','B',20,'public'),('A','D',35,'public'),('B','C',40,'public'),('B','E',25,'public'),
('C','F',30,'public'),('D','E',20,'public'),('D','G',30,'public'),('E','F',15,'public'),
('E','H',25,'staff'),('F','I',20,'public'),('G','H',15,'staff'),('H','I',35,'staff'),
('H','J',30,'staff'),('I','J',25,'public');

INSERT INTO items (item_id, item_name, category, description) VALUES
(1,'Entry Tickets','Tickets','Single-day entry tickets.'),
(2,'Teddy Bears','Prizes','Plush teddy bears for game prizes.'),
(3,'Game Tokens','Games','Tokens used at game booths.'),
(4,'Mineral Water','Food & Beverage','500 ml bottled water.'),
(5,'Souvenir Keychains','Souvenirs','Funfair-themed keychains.'),
(6,'First Aid Kits','Safety','Basic first aid kits.'),
(7,'Popcorn Supplies','Food & Beverage','Kernels, oil and packaging for popcorn.'),
(8,'Balloons','Decoration','Party balloons for decoration and sale.'),
(9,'Game Prizes','Prizes','Assorted small prizes.'),
(10,'Cleaning Supplies','Maintenance','Cleaning kits for facilities.');

INSERT INTO inventory_stock (item_id, location_id, quantity, minimum_stock) VALUES
(1,'B',300,100),(1,'H',1000,200),
(2,'H',50,10),(2,'E',2,15),
(3,'E',400,100),(3,'H',2000,300),
(4,'F',80,40),(4,'H',600,100),
(5,'G',60,25),(5,'H',300,50),
(6,'I',12,5),(6,'H',40,10),
(7,'F',15,20),(7,'H',150,30),
(8,'D',40,20),(8,'H',200,40),
(9,'E',70,30),(9,'H',120,20),
(10,'H',45,10),(10,'I',0,5);
