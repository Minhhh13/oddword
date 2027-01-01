import { randomInt } from 'node:crypto'
import { categories, normalize } from './deck.js'
import { pairsData } from './deck-core.js'

// Short associations, not definitions. Key by public category name, not the order of files on disk.
const scenes = `
Tropical fruit|Market stall=Quầy ngoài chợ|Warm climate=Khí hậu nóng|Ripeness matters=Độ chín rất quan trọng|Freshly picked=Mới hái
Orchard fruit & berries|Harvest basket=Giỏ mùa thu hoạch|Jam jars=Hũ mứt|Pie filling=Nhân bánh nướng|Picked by hand=Hái bằng tay
Vegetables|Produce aisle=Quầy nông sản|Fresh from the garden=Vừa hái ngoài vườn|Chopping board=Thớt gỗ|Wash it first=Rửa trước đã
Herbs & spices|A pinch=Một nhúm|Kitchen aromas=Mùi thơm trong bếp|Season to taste=Nêm vừa miệng|Grandma’s recipe=Công thức của bà
Sauces & dips|On the side=Để riêng bên cạnh|Little bowl=Chén nhỏ|Extra flavor=Thêm đậm đà|Just a spoonful=Chỉ một thìa
Grains, nuts & beans|Pantry jars=Lọ trong tủ bếp|By the kilo=Cân từng ký|Sacks at the market=Bao lớn ngoài chợ|Dry storage=Để nơi khô ráo
Milk, cheese & eggs|Breakfast spread=Bữa sáng thịnh soạn|Grocery run=Đi siêu thị|Expiry date=Hạn sử dụng|Baking aisle=Quầy nguyên liệu làm bánh
Meat & poultry|Butcher’s counter=Quầy hàng tươi sống|Protein=Chất đạm|Sunday dinner=Bữa tối chủ nhật|Seasoning=Gia vị
Fish & seafood|Morning catch=Mẻ lưới sáng|Fishing village=Làng chài|Harbor market=Chợ ven cảng|A bed of ice=Lớp đá lạnh
Vietnamese noodles|Chopsticks=Đôi đũa|Breakfast stall=Quán ăn sáng|Fresh herbs=Rau thơm|Street corner=Góc phố
Vietnamese classics|Family meal=Cơm gia đình|Hometown flavors=Hương vị quê nhà|Local specialty=Đặc sản địa phương|Mom’s cooking=Mẹ nấu
Vietnamese street food|After school=Tan học|Plastic stools=Ghế nhựa|Sidewalk vendor=Gánh hàng vỉa hè|Pocket money=Tiền tiêu vặt
Asian favorites|Food court=Khu ẩm thực|Travel menu=Thực đơn khi đi du lịch|Local flavors=Hương vị bản địa|Busy night market=Chợ đêm nhộn nhịp
Fast food|Combo deal=Gọi theo phần|Takeaway=Mua mang về|Quick lunch=Bữa trưa vội|Paper wrapper=Giấy gói
Bread & pastries|Bakery window=Tủ kính tiệm bánh|Crumbs=Vụn rơi|Freshly baked=Mới ra lò|Flour on the counter=Bột trên bàn
Snacks & candy|Movie night=Tối xem phim|Lunchbox treat=Quà vặt trong hộp cơm|Share a bag=Chia nhau một gói|Vending machine=Máy bán hàng tự động
Desserts|After dinner=Sau bữa tối|A little indulgence=Tự thưởng một chút|Sugar rush=Nạp đường|Save room for it=Nhớ chừa bụng
Vietnamese sweets|Childhood treat=Quà tuổi thơ|Afternoon stall=Quán quà chiều|Traditional recipe=Công thức gia truyền|Local market=Chợ quê
Cold drinks|Summer heat=Nắng hè|A long sip=Một ngụm dài|Condensation=Giọt nước đọng|Thirsty day=Ngày khát nước
Coffee & tea|Morning ritual=Thói quen buổi sáng|Café menu=Thực đơn quán nước|Cup and saucer=Tách và đĩa|Take a break=Nghỉ một lát
Bubble tea|Choose a topping=Chọn đồ ăn kèm|Sealed cup=Ly ép màng|After class=Sau giờ học|Sweetness level=Mức đường
Cooking methods|Recipe step=Một bước trong công thức|Chef’s hands=Bàn tay đầu bếp|Timing matters=Cần canh giờ|Kitchen prep=Chuẩn bị trong bếp
Kitchen tools|Chef’s choice=Đầu bếp chọn|Meal prep=Chuẩn bị bữa ăn|Clean up after=Dọn sau khi dùng|Cooking show=Chương trình nấu ăn
Taste & texture|First bite=Miếng đầu tiên|Food critic=Người đánh giá món ăn|Mouthfeel=Cảm giác trong miệng|Recipe review=Nhận xét món ăn
Pasta & Italian food|Rome=Thành Rome|Trattoria=Quán ăn kiểu Ý|Mediterranean=Địa Trung Hải|Family recipe=Công thức gia đình
Soup & salad|First course=Món đầu bữa|Serving bowl=Tô lớn|Light lunch=Bữa trưa nhẹ|Fresh ingredients=Nguyên liệu tươi
At the restaurant|Dining out=Đi ăn ngoài|Lunch rush=Giờ ăn trưa đông khách|Service=Phục vụ|Table for two=Bàn hai người
Tableware|Place setting=Chỗ ngồi đã bày sẵn|Dinner table=Bàn ăn|Cleanup time=Đến giờ dọn|Ready to serve=Sẵn sàng dọn món
Furniture & decor|House tour=Tham quan nhà|Interior designer=Nhà thiết kế nội thất|Moving day=Ngày chuyển nhà|Showroom=Phòng trưng bày
Household items|Home essentials=Vật dụng cần có|Utility cupboard=Tủ đồ gia dụng|Daily chores=Việc nhà hằng ngày|Moving boxes=Thùng chuyển nhà
Tools & repairs|Workshop=Xưởng thủ công|Hardware store=Cửa hàng kim khí|Weekend project=Dự án cuối tuần|Safety first=An toàn trước hết
Personal care|Bathroom shelf=Kệ phòng tắm|Morning routine=Thói quen buổi sáng|Travel kit=Túi đồ du lịch|Mirror time=Đứng trước gương
Clothes|Fitting room=Phòng thử đồ|Laundry day=Ngày giặt đồ|Wardrobe=Tủ đồ|Choose a size=Chọn kích cỡ
Accessories|Final touch=Điểm nhấn cuối|Outfit check=Ngắm lại bộ đồ|Fashion shop=Cửa hàng thời trang|Before heading out=Trước khi ra ngoài
School days|Back to class=Trở lại lớp|School year=Năm học|Teenage memories=Kỷ niệm thời đi học|Early mornings=Những buổi sáng sớm
Stationery|Desk drawer=Ngăn kéo bàn|Back to school=Mùa tựu trường|Bookshop=Nhà sách|Study supplies=Đồ dùng học tập
At work|Office life=Đời sống văn phòng|Weekdays=Ngày trong tuần|Team chat=Nhóm trò chuyện công ty|Career plans=Kế hoạch sự nghiệp
Professions|Job fair=Ngày hội việc làm|Career choice=Chọn nghề|Special training=Đào tạo chuyên môn|A day on duty=Một ngày làm việc
Gadgets|Electronics store=Cửa hàng điện tử|Tech review=Đánh giá công nghệ|New model=Mẫu mới|User manual=Sách hướng dẫn
Digital life|On screen=Trên màn hình|A few taps=Vài lần chạm|Settings menu=Mục cài đặt|Online habits=Thói quen lên mạng
Social media|Scrolling=Lướt mạng|Notifications=Thông báo|Going viral=Lan truyền nhanh|On your phone=Trên điện thoại
Sports|Tournament=Giải đấu|Practice session=Buổi tập|Athletes=Vận động viên|Crowd cheering=Khán giả reo hò
Match day|Stadium=Sân vận động|Live commentary=Bình luận trực tiếp|Fans watching=Cổ động viên theo dõi|Big tournament=Giải đấu lớn
Fitness|Gym bag=Túi tập|Training plan=Kế hoạch tập luyện|Keep moving=Vận động liên tục|Sweat=Mồ hôi
Musical instruments|Rehearsal=Buổi tập dượt|Concert hall=Phòng hòa nhạc|Making sound=Tạo âm thanh|Practice every day=Tập mỗi ngày
Music|Recording studio=Phòng thu|Headphones=Tai nghe|Live performance=Biểu diễn trực tiếp|Listen closely=Lắng nghe kỹ
Art & design|Creative studio=Xưởng sáng tạo|Gallery wall=Tường phòng trưng bày|Visual idea=Ý tưởng hình ảnh|Portfolio=Hồ sơ tác phẩm
Crafts & hobbies|Spare time=Thời gian rảnh|Weekend class=Lớp cuối tuần|Creative project=Dự án sáng tạo|Patience=Kiên nhẫn
Movies|Big screen=Màn ảnh rộng|Opening night=Đêm công chiếu|Popcorn=Bắp rang|End credits=Danh sách cuối phim
TV & celebrity|Entertainment news=Tin giải trí|Prime time=Giờ vàng|Famous faces=Gương mặt nổi tiếng|In the spotlight=Dưới ánh đèn
Books & stories|Library=Thư viện|Page turn=Lật trang|Bedtime reading=Đọc trước khi ngủ|Printed words=Chữ in
Video games|Loading screen=Màn hình chờ|Digital world=Thế giới ảo|Controller=Tay cầm|Just one more round=Thêm một ván nữa
Tabletop games|Game night=Tối chơi cùng bạn|Take turns=Luân phiên|House rules=Luật riêng|Around a table=Quây quanh bàn
Toys & childhood|Playtime=Giờ chơi|Childhood memories=Kỷ niệm tuổi thơ|Little hands=Bàn tay nhỏ|School holidays=Kỳ nghỉ học
Parties|Friends over=Bạn bè đến nhà|Big celebration=Dịp ăn mừng|Group photos=Chụp ảnh nhóm|A night to remember=Một đêm đáng nhớ
Feelings|State of mind=Tâm trạng|Heart and mind=Trái tim và lý trí|Hard to hide=Khó giấu|Diary entry=Trang nhật ký
Personality|First impressions=Ấn tượng ban đầu|Character trait=Nét tính cách|Describe a friend=Miêu tả một người bạn|How people act=Cách mọi người cư xử
Gestures & expressions|Body language=Ngôn ngữ cơ thể|A little signal=Tín hiệu nhỏ|Act it out=Diễn thử|Watch closely=Quan sát kỹ
Relationships|Family photo=Ảnh gia đình|Personal life=Chuyện riêng tư|People close to you=Người thân thiết|Life stories=Chuyện đời
Traditions & festivals|Calendar reminder=Nhắc lịch|Annual tradition=Thông lệ hằng năm|Family memories=Kỷ niệm gia đình|Special occasion=Dịp đặc biệt
On stage|Spotlight=Ánh đèn sân khấu|Live audience=Khán giả tại chỗ|Backstage=Hậu trường|Showtime=Giờ diễn
Money & shopping|Wallet=Ví tiền|Bank balance=Số dư ngân hàng|At the counter=Tại quầy|Keep track of costs=Theo dõi chi phí
Magic & legends|Storybook=Trang truyện|Fantasy world=Thế giới kỳ ảo|Ancient tale=Chuyện xưa|Imagination=Trí tưởng tượng
Daily routines|At home=Ở nhà|Everyday habit=Thói quen hằng ngày|Part of the day=Một phần trong ngày|Without thinking=Theo phản xạ
Wild mammals|Nature documentary=Phim tài liệu thiên nhiên|Wildlife park=Vườn thú hoang dã|Animal tracks=Dấu chân thú|Natural habitat=Môi trường sống
Birds|Feathers=Lông vũ|Nest=Tổ|Binoculars=Ống nhòm|Hatching=Nở từ trứng
Ocean life|Underwater=Dưới nước|Salt water=Nước mặn|Diving trip=Chuyến đi lặn|Aquarium=Thủy cung
Small creatures|Garden discovery=Phát hiện ngoài vườn|Close-up photo=Ảnh cận cảnh|Tiny world=Thế giới tí hon|Look under a leaf=Nhìn dưới lá
Pets and farm animals|Feeding time=Giờ cho ăn|Animal care=Chăm sóc vật nuôi|Vet visit=Khám thú y|Lives near people=Sống gần con người
Trees and plants|Roots=Rễ|Greenery=Mảng xanh|Sunlight=Ánh nắng|Botanical garden=Vườn bách thảo
Flowers|Florist=Tiệm hoa|Garden in bloom=Vườn nở rộ|Petals=Cánh mỏng|Spring colors=Sắc xuân
Weather|Forecast=Dự báo|Look outside=Nhìn ra ngoài|Change of plans=Thay đổi kế hoạch|Seasons=Các mùa
Landscapes|Nature photography=Ảnh thiên nhiên|Geography lesson=Giờ địa lý|Wide view=Tầm nhìn rộng|Outdoor scenery=Cảnh ngoài trời
Waterways and coasts|Blue on a map=Màu xanh trên bản đồ|Water cycle=Vòng tuần hoàn nước|By the shore=Ven bờ|Geography=Địa lý
Countries|National flag=Quốc kỳ|Passport stamp=Dấu hộ chiếu|World atlas=Tập bản đồ thế giới|International travel=Du lịch quốc tế
World cities|Skyline=Đường chân trời|Street map=Bản đồ đường phố|Urban life=Đời sống đô thị|Busy streets=Đường phố nhộn nhịp
Famous landmarks|Postcard=Bưu thiếp|Travel bucket list=Danh sách nơi muốn đến|Tourist photo=Ảnh du lịch|Famous view=Cảnh nổi tiếng
Vietnam destinations|Domestic trip=Du lịch trong nước|Local dishes=Đặc sản địa phương|Long weekend=Kỳ nghỉ dài|Vietnam map=Bản đồ Việt Nam
Vietnam landmarks|Sightseeing=Tham quan|Guidebook=Sách hướng dẫn|Souvenir photo=Ảnh kỷ niệm|Tour guide=Hướng dẫn viên
Around town|Neighborhood=Khu phố|City map=Bản đồ thành phố|Walk down the street=Đi dọc phố|Nearby stop=Điểm dừng gần đây
Country life|Fresh air=Không khí trong lành|Rural scene=Cảnh đồng quê|Village roads=Đường làng|Back home=Về quê
Tourist attractions|Sightseeing=Tham quan|Tour group=Đoàn du lịch|Weekend outing=Đi chơi cuối tuần|Opening hours=Giờ mở cửa
Holiday stays|Vacation booking=Đặt chỗ đi nghỉ|Overnight=Qua đêm|Guest review=Đánh giá của khách|Suitcase=Va li
On the road|Travel plans=Kế hoạch du lịch|Packing list=Danh sách hành lý|Away from home=Xa nhà|Vacation time=Kỳ nghỉ
Vehicles|Wheels=Bánh xe|On the move=Di chuyển|Traffic=Giao thông|Parking spot=Chỗ đỗ
Roads and traffic|Driving lesson=Giờ học lái|Rush hour=Giờ cao điểm|Daily commute=Đi làm hằng ngày|Road safety=An toàn giao thông
By air and sea|Long journey=Hành trình dài|Adventure=Phiêu lưu|Beyond the highway=Ngoài đường bộ|On board=Trên tàu
Public transport|Passenger=Hành khách|Travel schedule=Lịch trình|Daily departures=Khởi hành mỗi ngày|Waiting in line=Xếp hàng
Camping|Night outdoors=Đêm ngoài trời|Forest trip=Chuyến đi rừng|Wilderness=Thiên nhiên hoang dã|Weekend getaway=Đi trốn cuối tuần
Outer space|Astronomy=Thiên văn học|Beyond our skies=Ngoài bầu trời|Telescope=Kính thiên văn|Space documentary=Phim tài liệu vũ trụ
Physics|Science class=Giờ khoa học|Experiment=Thí nghiệm|Lab equipment=Dụng cụ thí nghiệm|Natural laws=Quy luật tự nhiên
Chemistry|Laboratory=Phòng thí nghiệm|Safety goggles=Kính bảo hộ|Science textbook=Sách khoa học|Test sample=Mẫu thử
Human body|Anatomy=Giải phẫu|Doctor’s chart=Sơ đồ y khoa|Health check=Khám sức khỏe|Part of us=Một phần cơ thể
Metals and minerals|Underground=Dưới lòng đất|Mining=Khai thác mỏ|Raw material=Nguyên liệu thô|Geology=Địa chất
Animal features|Wildlife=Động vật hoang dã|Nature show=Chương trình thiên nhiên|At the zoo=Ở sở thú|Nature guide=Sách về thiên nhiên
Pond life|Fresh water=Nước ngọt|By the reeds=Bên bụi lau|Muddy bank=Bờ bùn|Wetlands=Đất ngập nước
Outdoor adventures|Fresh air=Không khí trong lành|Weekend escape=Đi chơi cuối tuần|Nature trip=Chuyến đi thiên nhiên|Gear checklist=Danh sách dụng cụ
Beach day|Summer holiday=Nghỉ hè|Ocean breeze=Gió biển|Bare feet=Chân trần|Coastline=Bờ biển
Gardening|Backyard=Sân sau|Green thumb=Mát tay trồng cây|Outdoor chores=Việc ngoài vườn|Growing season=Mùa gieo trồng
Maps and geography|Atlas=Tập bản đồ|Globe=Quả địa cầu|School atlas=Bản đồ giáo khoa|Finding your way=Tìm đường
Time and dates|Calendar=Lịch|Planning ahead=Lên kế hoạch|Daily schedule=Thời gian biểu|Keeping track=Theo dõi thời gian
Colors|Paint samples=Mẫu sơn|Artist’s palette=Bảng màu họa sĩ|Shade=Sắc độ|Fashion choice=Lựa chọn thời trang
Planet and environment|Planet Earth=Trái Đất|Ecology=Sinh thái học|Our future=Tương lai chúng ta|Environmental impact=Tác động môi trường
Shapes and patterns|Sketchbook=Sổ vẽ|Geometry=Hình học|Visual design=Thiết kế hình ảnh|Draw it on paper=Vẽ lên giấy
`

// Narrow associations are shared across related words. The English pattern is
// matched at word boundaries, so "pear" cannot match "pearl".
const associations = {
  food: `
guava,wax apple,june plum,green mango|Crunchy bite=Cắn giòn rụm
rambutan,lychee,mangosteen,star apple|Peel and pit=Bóc vỏ bỏ hạt
soursop,sugar apple|Creamy pulp=Thịt mềm mịn
pomelo,grapefruit,tangerine,^orange$|Juicy segments=Múi mọng nước
grapes,blueberry,blackcurrant|Tiny bunches=Chùm nhỏ
fig,date,prune,dried apricot|Often dried=Thường đem phơi khô
cucumber,zucchini,eggplant,bitter melon|Long shape=Dáng thuôn dài
^pumpkin$,^squash$,^watermelon$|Carve it open=Bổ ra
bamboo shoots,bean sprouts|Young shoots=Chồi non
pepper,paprika,curry powder,turmeric|Colorful seasoning=Gia vị nhiều màu
sea salt,table salt,^brown sugar$,^white sugar$|Crystals=Tinh thể
oil,butter|Greasy fingers=Dính tay
salsa,hummus,guacamole|Party dip=Chấm ăn khi tụ họp
flour,cornstarch,starch|Fine powder=Bột mịn
white rice,brown rice,jasmine rice|Rice cooker=Nồi cơm điện
plain yogurt,kefir,yogurt|Live cultures=Men sống
cheese,butter|Made from milk=Làm từ sữa
egg yolk|Golden center=Phần giữa màu vàng
steak,pork chop,ribs|Grill marks=Vệt vỉ nướng
sausage,hot dog|Long and round=Hình trụ dài
anchovy,sardine,tuna|Often canned=Hay đóng hộp
fish balls,meatballs,beef balls|Rolled by hand=Vo tròn bằng tay
snails,scallops,oysters|Shells on the plate=Vỏ trên đĩa
porridge,congee|Spoonfuls=Múc từng thìa
rice paper|Thin sheets=Lá mỏng
kimchi,pickle,fermented|Preserved in jars=Ủ trong hũ
pie,tart|Crust=Vỏ bánh
^still water$,^spring water$,^mineral water$,^sparkling water$|Clear liquid=Chất lỏng trong suốt
watermelon juice,pineapple juice,orange juice,apple juice,grape juice|Fruit press=Máy ép trái cây
less ice,less sugar|Customize your order=Tùy chỉnh khi gọi món
fork,spoon,chopsticks|Hand to mouth=Đưa lên miệng
ladle,measuring cup,spoon|Scoop it up=Múc lên
pan,pot,stockpot|On the stove=Trên bếp
crispy,crunchy,chewy|Teeth=Răng
penne,macaroni|Hollow tubes=Ống rỗng
^mango$|Large flat pit=Hạt to dẹt|Yellow flesh=Thịt vàng
^papaya$|Black seeds=Hạt đen|Scoop with a spoon=Múc bằng thìa
lychee,longan,rambutan,mangosteen|White flesh=Ruột trắng|Peel by hand=Bóc bằng tay
durian|Strong smell=Mùi rất nồng|Spiky shell=Vỏ đầy gai
jackfruit|Sticky sap=Nhựa dính|Yellow pods=Múi vàng
pineapple|Spiky crown=Chóp gai|Tropical rings=Khoanh tròn nhiệt đới
^banana$,lady finger banana,cavendish banana|Yellow peel=Vỏ vàng|Curved shape=Dáng cong
^coconut$|Palm tree=Cây họ cọ|Hard shell=Vỏ cứng
dragon fruit,kiwi|Tiny black seeds=Hạt đen li ti
watermelon|Summer picnic=Dã ngoại mùa hè|Red wedges=Miếng bổ đỏ
avocado|Creamy green=Ruột xanh béo|Toast topping=Phết lên bánh mì nướng
^guava$,^green mango$,^june plum$,^green papaya$|Chili salt=Muối ớt
grapefruit,pomelo,orange juice,lemon,lime$,kumquat,tangerine,^orange$|Citrus peel=Vỏ thơm tinh dầu|Juice squeezer=Dụng cụ vắt
^apple$,^pear$,asian pear,green apple,red apple|Crisp bite=Cắn giòn rụm|Crunchy core=Lõi cứng
^strawberry$,^cherry$,^blueberry$,^raspberry$,^cranberry$,^blackcurrant$,^blackberry$,^peach$|Yogurt topping=Ăn cùng sữa chua|Summer jam=Mứt mùa hè
grapes,raisin|Vineyard=Vườn trồng nho
carrot,beetroot,turnip,radish,potato,cassava,taro,yam|Root harvest=Thu hoạch củ
lettuce,spinach,kale,cabbage,cilantro,mint,basil,bok choy,dill,bay leaf|Leafy greens=Lá xanh
broccoli,cauliflower|Tiny trees=Cây nhỏ xíu
mushroom,shiitake,enoki|Forest floor=Nền rừng
garlic,onion,chives,leek,scallion|Strong breath=Mùi vương trong miệng
cinnamon,ginger,clove,cloves,nutmeg|Warming spice=Vị cay ấm
chili,wasabi,hot sauce,spicy|Tongue tingles=Tê đầu lưỡi
vinegar,pickle,tamarind,lemonade,sour|Pucker up=Chua nhăn mặt
syrup,honey,caramel,condensed milk|Sticky drizzle=Rưới một lớp sánh
ketchup,^mustard$,mayonnaise,hot dog,hamburger|Barbecue stand=Quầy đồ nướng
soy sauce,fish sauce,shrimp paste,oyster sauce|Salty seasoning=Gia vị mặn
^white rice$,^brown rice$,quinoa,barley,oats|Small grains=Hạt nhỏ
peanut,pistachio,almond,cashew,hazelnut,sunflower seeds,sesame,pine nuts|Roasted aroma=Mùi rang thơm
green beans,black beans,red beans,mung beans,peas,lentils,chickpeas|Pods=Quả có nhiều hạt
^fresh milk$,^whole milk$,^yogurt$,^plain yogurt$,^whipped cream$,^cheese$,mozzarella,brie,parmesan,ricotta|Chilled aisle=Quầy đồ lạnh
cheddar,parmesan,mozzarella,gouda,blue cheese|Pizza topping=Rắc lên bánh nướng
egg,eggs,balut,omelet|Crack the shell=Đập vỏ
beef,steak,brisket,tenderloin|Red meat=Thịt đỏ
pork,bacon,ham|From a pig=Từ lợn
chicken,turkey,duck breast,duck leg,goose meat|Poultry counter=Quầy gia cầm
jerky,floss,dried,raisins,raisin,prune|Moisture removed=Đã rút bớt nước
shrimp,prawn,crab,lobster,crayfish|Shells=Vỏ cứng
clam,mussel,scallop,^oyster$|Two shells=Hai mảnh vỏ
squid,octopus,cuttlefish|Tentacles=Xúc tu|Ink=Mực đen
salmon,tuna,sardine,mackerel,basa fish,carp,tilapia,sea bass,catfish|Fins=Vây
pho,noodles,ramen,hu tieu,bun bo|Slurp it up=Húp xì xụp
spaghetti,fettuccine,linguine|Twirl on a fork=Cuốn bằng nĩa
dumplings,wonton,steamed bun,ravioli,spring rolls,banh mi|Hidden filling=Nhân bên trong
grilled,barbecue,bbq,skewers|Charcoal=Than hồng
fried,fries,tempura,fritters,donuts,chips,nuggets|Hot oil=Dầu nóng
sushi,sashimi,ramen,udon,soba,onigiri,takoyaki,tempura,miso,teriyaki,mochi,matcha|Japan=Nhật Bản
kimchi,bulgogi,bibimbap,kimbap,tteokbokki|Korea=Hàn Quốc
naan,butter chicken,biryani,samosa|India=Ấn Độ
curry,tom yum|Fragrant broth=Nước dùng thơm
pizza|Cheesy slice=Miếng kéo sợi
burger,cheeseburger,hamburger|Sesame bun=Bánh rắc mè
bread,baguette,sourdough,brioche,bagel|Kneaded dough=Khối bột nhào
croissant,puff pastry,danish|Flaky layers=Nhiều lớp mỏng
muffin,cupcake,pancake,^waffle$,sponge cake|Batter=Bột lỏng
popcorn,potato chips,crackers,pretzels|Salty crunch=Giòn mặn
chocolate,brownie,mocha|Cocoa=Ca cao
candy,caramel,lollipop,gummy bears,taffy|Sugar crystals=Tinh thể đường
gelato,sorbet,ice cream,popsicle,frozen yogurt|Melts fast=Tan nhanh|Freezer=Ngăn đá
birthday cake,cupcake,chocolate cake,red velvet cake|Candles=Nến
sweet soup,jelly$,red bean,black bean|Dessert spoon=Thìa ăn chè
sticky rice,rice cake|Chewy grains=Hạt dẻo
moon cake,mooncake,star lantern|Full moon=Trăng tròn
juice,smoothie|Blender=Máy xay
soda,cola,sparkling water,champagne,fizzy|Bubbles=Bọt khí
coffee,espresso,^latte$,iced latte,mocha,cappuccino,arabica,robusta|Caffeine=Cafein|Roasted beans=Hạt rang
tea,matcha,oolong,teapot|Steeped leaves=Lá ngâm
pearls,boba|Chewy topping=Hạt dai
steam,boil,simmer,blanch,stew|Hot water=Nước sôi
^chop$,^slice$,^dice$,^peel$,knife,cleaver,peeler|Sharp edge=Lưỡi sắc
whisk,blender,^stir$,^mix$,knead|Mixing bowl=Tô trộn
oven,toaster,bake,roast,grill,stove|Heat source=Nguồn nhiệt
chowder,soup,broth,stew|A ladle=Cái vá
salad,coleslaw,vinaigrette|Toss gently=Trộn nhẹ
waiter,waitress,barista,chef,bartender|Apron=Tạp dề
coupon,discount,sale,bargaining|Lower price=Giá giảm
wine glass,bowl,plate,saucer,cup,pitcher,mug|Cupboard=Tủ chén
`,
  life: `
curtains,rug,carpet,blanket|Soft furnishings=Đồ vải trong nhà
wallpaper,poster,wall clock,painting|On the wall=Trên tường
remote control,extension cord,light switch|Power button=Nút nguồn
rope,zip tie,shoelaces|Tie it tight=Buộc chặt
hard hat,dust mask,goggles|Protection=Bảo hộ
sunscreen,face wash,moisturizer,face mask|Skin care=Dưỡng da
razor,nail clippers,scissors|Trim carefully=Tỉa cẩn thận
dress,blouse,skirt|Outfit for a date=Đồ đi hẹn hò
suit,necktie,vest|Formal occasion=Dịp trang trọng
sunglasses,glasses,contact lenses|Over your eyes=Đeo ở mắt
wristwatch,bracelet,bangle|Wrist=Cổ tay
classmate,deskmate,class president|Fellow student=Bạn cùng học
textbook,notebook,diary,sketchbook|Bound pages=Trang đóng thành quyển
ruler,compass,protractor|Geometry class=Giờ hình học
manager,team leader,director|In charge=Phụ trách
meeting,conference,agenda|Shared calendar=Lịch chung
printer,scanner,photocopier|Office paper=Giấy văn phòng
wifi,wi fi,router,sim card,internet|Connection=Kết nối
upload,download,copy,paste|Transfer=Chuyển dữ liệu
selfie,profile picture,filter|Photo=Ảnh
emoji,meme,gif,sticker|Chat reaction=Phản ứng trong tin nhắn
ice skating,ice hockey,skiing|Winter games=Thi đấu mùa đông
swimming,diving|Pool=Bể bơi
halftime,extra time,stoppage time|Watching the clock=Nhìn đồng hồ
yoga,stretching,balance,pilates|Flexibility=Độ dẻo
rhythm,drums,beat,tempo|Counting beats=Đếm nhịp
lyrics,verse,chorus,melody|Part of a song=Một phần bài hát
logo,font,pattern,typography|Graphic design=Thiết kế đồ họa
clay,pottery,ceramics|Kiln=Lò nung
trailer,teaser,advertisement,commercial|Short preview=Đoạn giới thiệu ngắn
^horror film$,ghost,haunted house|Goosebumps=Nổi da gà
^avatar$,^player$,^character$|In your place=Đại diện cho bạn
bluff,poker|Keep a straight face=Giữ mặt tỉnh bơ
confetti,garland,party hat,balloons|Decorations=Đồ trang trí
gift bag,wrapping paper,present|A surprise inside=Bất ngờ bên trong
kind,friendly,polite,helpful|Easy to get along with=Dễ gần
quiet,shy,modest|Not the center of attention=Không thích nổi bật
brave,reckless,bold|Taking risks=Chấp nhận rủi ro
nod,wink,shrug,wave|Silent answer=Trả lời không lời
whisper,shout,scream,sigh|Sound of a voice=Tiếng người
chair,sofa,stool,couch,beanbag|Take a seat=Ngồi xuống
bed,mattress,pillow,blanket,duvet|Lights out=Tắt đèn
shelf,bookcase,cabinet,wardrobe,shoe rack|Storage=Cất đồ
chandelier,lamp,flashlight,candle|Brightens a room=Thắp sáng phòng
^broom$,dustpan,mop,sponge,duster,detergent,bleach,vacuum cleaner|Spring cleaning=Tổng vệ sinh
hanger,clothesline,laundry,iron|Fresh clothes=Quần áo sạch
^key$,padlock,doorbell,hinge|Front door=Cửa chính
hammer,screw,^nail$,pliers,screwdriver,drill,saw,handsaw|Toolbox=Hộp dụng cụ
paintbrush,paint roller,sandpaper|Smooth finish=Bề mặt nhẵn
toothbrush,floss,mouthwash,toothpaste|Dentist’s advice=Lời khuyên của nha sĩ
shampoo,conditioner,hair dryer,hairbrush,comb,hair gel|Hair salon=Tiệm tóc
^soap bar$,^hand soap$,bathtub,bath towel,shower,body wash|Rinse off=Xả nước
perfume,lipstick,mascara,blush,eyeliner,nail polish|Vanity table=Bàn trang điểm
shirt,blouse,turtleneck,sweater,hoodie,cardigan|Sleeves=Tay áo
jacket,coat,raincoat,anorak|Outer layer=Lớp ngoài
jeans,trousers,shorts,leggings,pants,sweatpants,skirt|Waistband=Cạp
kimono,ao dai,hanbok|Traditional outfit=Trang phục truyền thống
sneakers,loafers,boots,sandals,slippers,high heels|Pair of feet=Đôi chân
hat,cap,beanie,helmet,headband|On your head=Đội trên đầu
necklace,earrings,^ring$,bracelet,bangle,brooch|Jewelry box=Hộp trang sức
tote bag,crossbody bag,gift bag,backpack,wallet,purse|Carry things=Đựng đồ
teacher,tutor,principal,professor|Staff room=Phòng giáo viên
quiz,exam,midterm,report card,test,final exam|Grades=Điểm số
pencil$,pen$,highlighter,marker,chalk,crayon|Make a mark=Để lại nét
glue,duct tape,electrical tape,stapler,paper clip|Hold things together=Gắn lại với nhau
salary,wage,bonus,pay raise,overtime|Payday=Ngày nhận lương
resume,job interview,cover letter,recruitment|Hiring=Tuyển người
doctor,nurse,dentist,pharmacist,surgeon|White coat=Áo blouse trắng
lawyer,judge,detective,police officer|Law=Pháp luật
architect,engineer,carpenter,electrician|Building site=Công trường
journalist,photographer,reporter,cameraman|Media coverage=Đưa tin
smartphone,tablet,laptop,monitor,e reader|Display=Màn hình
headphones,earbuds,speaker,microphone|Volume knob=Nút âm lượng
charger,charging cable,power bank,battery|Low power=Sắp hết pin
usb,hard drive,cloud storage,memory card|File backup=Sao lưu tệp
username,password,pin,sign up,log in|Account access=Truy cập tài khoản
email,inbox,message,group chat,video call|Keep in touch=Giữ liên lạc
like,share,comment,post,repost,follower,friend request,profile picture|Your feed=Bảng tin
soccer,futsal,football,goalkeeper,striker,offside,penalty kick,free kick|Goal posts=Cột gôn
tennis,badminton,squash|Racket=Vợt
volleyball,basketball,^baseball$,rugby,handball|Team ball game=Chơi bóng theo đội
boxing,judo,karate,kickboxing,wrestling|One against one=Đấu tay đôi
race,sprint,marathon,relay|Finish line=Vạch đích
gold medal,trophy,champion,runner up|Podium=Bục trao giải
push up,pull up,sit up,plank,squat,burpee|Body weight=Trọng lượng cơ thể
dumbbell,kettlebell,barbell,weightlifting|Heavy lifting=Nâng vật nặng
guitar,ukulele,violin,banjo,cello,harp,lute|Strings=Dây đàn
piano,organ,synthesizer,accordion|Keys=Phím đàn
flute,trumpet,trombone,clarinet,saxophone|Blowing=Thổi hơi
drum,drums,cymbals,tambourine,drumsticks|Percussion=Bộ gõ
singer,rapper,choir,duet,karaoke|Voice=Giọng hát
song,^album$,playlist,soundtrack,pop music,jazz|Streaming=Nghe trực tuyến
painting,watercolor,sketch,canvas,easel,portrait|Artist’s studio=Xưởng họa
sewing,knitting,crochet,embroidery,needle,thread|Stitches=Mũi khâu
origami,paper crane,paper lantern|Folds=Nếp gấp
photography,tripod,lens,photograph,selfie|Focus=Lấy nét
actor,stunt double,^extra$,lead role,tv host|On camera=Trước ống kính
director,producer,screenwriter,script|Behind the scenes=Hậu trường
episode,sitcom,series,binge watching|Next season=Mùa tiếp theo
novel,short story,fairy tale,comic book,mystery,fantasy|Plot=Cốt truyện
chapter,prologue,footnote,title,contents|Page numbers=Số trang
quest,level,experience points,achievement,leaderboard|Progress=Tiến độ
chess,rook,^knight$,bishop,pawn,checkmate|Black and white pieces=Quân đen trắng
playing cards,king card,queen card,poker,spades,hearts,ace,blackjack|Deck=Bộ bài
doll,puppet,teddy bear,action figure|Pretend friend=Bạn tưởng tượng
invitation,guest list,^host$,party$|RSVP=Xác nhận tham dự
disco ball,dj,dance floor|Loud speakers=Loa lớn
sadness,disappointment,homesickness,loneliness,regret|Heavy heart=Nặng lòng
happiness,excitement,pride,relief,gratitude,affection|A good feeling=Cảm giác dễ chịu
fear,anxiety,stress,embarrassment|Racing heart=Tim đập nhanh
smile,laugh,giggle,smirk,frown|Facial muscles=Cơ mặt
handshake,fist bump,wave,thumbs up,clap|Hands=Bàn tay
^mother$,^father$,grandmother,grandfather,sibling,brother,sister,son,daughter|Family tree=Gia phả
crush,first date,boyfriend,girlfriend,marriage proposal,bride,groom|Romance=Tình yêu
lunar new year,lucky money,new year wishes,first visitor|Red envelopes=Bao lì xì
christmas,santa claus|December=Tháng mười hai
dance,ballet,tango,tap dance,dancer|Footwork=Bước chân
^coin$,banknote,cash,debit card,credit card|Payment=Thanh toán
deposit,loan,interest,savings account|Bank branch=Chi nhánh ngân hàng
^dragon$,unicorn,mermaid,elf,^fairy$,troll|Mythical creature=Sinh vật thần thoại
wizard,witch,wand,potion,spell|Sorcery=Phù phép
wake up,get out of bed,set an alarm,brush your teeth,get dressed|Early morning=Sáng sớm
dream,snoring,go to bed,nap,sleep in|Closed eyes=Nhắm mắt
`,
  world: `
bear$,raccoon,skunk|Furry coat=Bộ lông dày
squirrel,chipmunk|Tree climber=Leo cây
hedgehog,porcupine|Sharp spines=Gai nhọn
deer,reindeer,moose|Antlers=Gạc
woodpecker,hummingbird,heron|Long beak=Mỏ dài
flamingo,crane,heron|Long legs=Chân dài
swan,duck,goose|Webbed feet=Chân có màng
ant,bee,termite|Colony=Sống thành đàn
cricket,cicada|Summer sounds=Âm thanh mùa hè
goldfish,guppy|Fish tank=Bể kính
rabbit,hamster|Little paws=Bàn chân nhỏ
bamboo,sugarcane|Jointed stems=Thân chia đốt
sunflower,daisy,chrysanthemum|Many petals=Nhiều cánh
fog,mist,dew|Early morning=Sáng sớm
breeze,gale,tornado|Moving air=Không khí chuyển động
cave,cavern,stalactite|Underground=Dưới lòng đất
lake,pond,reservoir|Still water=Mặt nước tĩnh
egypt,south africa,kenya|Africa=Châu Phi
sydney,melbourne|Australia=Úc
berlin|Germany=Đức
madrid,barcelona|Spain=Tây Ban Nha
singapore,bangkok,kuala lumpur|Tropical city=Thành phố nhiệt đới
bridge,tower,statue,monument|Engineering feat=Kỳ công xây dựng
bakery,cafe,restaurant|Grab a bite=Ăn nhẹ
bookstore,library|Bookshelves=Kệ sách
wheel,handlebars,brake,horn,headlight|Vehicle part=Bộ phận xe
bulldozer,excavator,tractor|Heavy machinery=Máy hạng nặng
canoe,kayak,rowboat|Paddles=Mái chèo
flashlight,headlamp|See in the dark=Nhìn trong bóng tối
galaxy,nebula,milky way|Deep space=Không gian xa xôi
speed,gravity,force,energy,mass|Equations=Phương trình
solid,liquid,gas,melting,evaporation|States of matter=Trạng thái vật chất
heart,liver,stomach,brain,lung|Internal organ=Nội tạng
iron,steel,copper,aluminum,tin,lead|Metalwork=Gia công kim loại
limestone,granite,sandstone,marble|Quarry=Mỏ đá
bark,meow,roar|Animal call=Tiếng kêu
seashell,driftwood|Washed up on shore=Dạt vào bờ
flowerpot,hanging basket,flowerbed|New soil=Đất mới
latitude,longitude,equator|Imaginary line=Đường tưởng tượng
morning,evening,noon,midnight|Time of day=Thời điểm trong ngày
pink,peach,lilac|Soft tones=Tông nhẹ
solar power,wind power,hydropower|Renewable energy=Năng lượng tái tạo
floral print,polka dots,stripes,leopard print|Fabric pattern=Họa tiết vải
^lion$,^tiger$,^leopard$,cheetah,panther|Big cat=Mèo lớn
^lion$|Mane=Bờm|King of the jungle=Chúa sơn lâm
tiger,zebra|Stripes=Vằn
leopard,cheetah|Spotted coat=Lông đốm
elephant|Trunk=Vòi|Tusks=Ngà
giraffe|Long neck=Cổ dài
kangaroo,koala|Australia=Úc
panda|Bamboo=Tre
wolf|Howl=Hú
camel|Desert caravan=Đoàn lữ hành sa mạc
gorilla,gibbon,chimpanzee,orangutan,monkey|Primate=Linh trưởng
owl,bat|Active at night=Hoạt động ban đêm
eagle,falcon,hawk,owl|Bird of prey=Chim săn mồi
duck,goose,swan,pelican|Water birds=Chim nước
parrot,cockatoo|Imitation=Bắt chước
penguin,ostrich,emu|Flightless=Không bay được
dolphin,orca,whale,seal,walrus|Breathes air=Thở bằng phổi
shark|Sharp teeth=Răng sắc|Dorsal fin=Vây lưng
octopus,squid,jellyfish|Tentacles=Xúc tu
lobster,crab,snail,clam,mussel,turtle$|Hard shell=Mai hay vỏ cứng
bee,wasp,mosquito|Buzzing=Vo ve
butterfly,moth,caterpillar,cocoon|Metamorphosis=Biến thái
spider,spiderweb|Silk threads=Tơ mảnh
^dog$,puppy,poodle,husky,beagle|Barking=Sủa|Wagging tail=Vẫy đuôi
cat,kitten|Purring=Kêu rừ rừ|Whiskers=Ria mép
^horse$,pony,donkey,cow,goat,water buffalo,calf|Hooves=Móng guốc
hen,rooster,chick,chicken,duck|Farmyard=Sân trại
mango tree,coconut tree,jackfruit tree,banana tree|Tropical harvest=Mùa quả nhiệt đới
pine,oak,banyan,willow|Tree trunk=Thân gỗ
rose,carnation,bouquet,tulip|Valentine’s gift=Quà ngày tình nhân
lotus,water lily,lotus leaf,duckweed|Pond surface=Mặt ao
jasmine,lavender,rose|Perfume=Nước hoa
drizzle,rain,downpour,monsoon,puddle|Umbrella=Ô che
snow,hail,blizzard,frost,winter|Freezing=Lạnh cóng
thunder,lightning,tornado,hurricane|Storm warning=Cảnh báo bão
sunshine,summer,heat wave,drought|High temperature=Nhiệt độ cao
^mountain$,hill,summit,peak,cliff|High up=Trên cao
volcano,lava|Molten rock=Đá nóng chảy
desert,oasis,sand|Dry heat=Nóng khô
river,stream,waterfall,canal|Flowing current=Dòng chảy
island,archipelago,reef,ocean,gulf,coast|Salt water=Nước mặn
vietnam,thailand,cambodia,laos,malaysia,philippines,indonesia,singapore|Southeast Asia=Đông Nam Á
^japan$,^china$,south korea|East Asia=Đông Á
brazil,argentina,peru,chile|South America=Nam Mỹ
spain,france,germany,italy,netherlands,norway,switzerland,portugal|Europe=Châu Âu
tokyo,osaka,mount fuji|Japan=Nhật Bản
seoul,busan|South Korea=Hàn Quốc
shanghai,hong kong,beijing|China=Trung Quốc
paris,eiffel tower,louvre|France=Pháp|Seine=Sông Seine
rome,venice,leaning tower of pisa,colosseum|Italy=Ý
london,big ben,buckingham palace|Britain=Anh
new york,statue of liberty,miami,san francisco,golden gate bridge|USA=Hoa Kỳ
hanoi,ha long,ha giang,moc chau,ninh binh,hai phong,sapa|Northern Vietnam=Miền Bắc
ho chi minh city,can tho,ca mau,ben tre,phu quoc,vung tau|Southern Vietnam=Miền Nam
da nang,hue,hoi an,quy nhon,ly son|Central Vietnam=Miền Trung
hoan kiem lake,west lake,turtle tower,ngoc son temple,one pillar pagoda,temple of literature,long bien bridge|Hanoi=Hà Nội
ben thanh market,landmark 81,cu chi tunnels|Saigon=Sài Gòn
supermarket,market,mall,convenience store|Shopping basket=Giỏ hàng
hospital,pharmacy,clinic|Health care=Chăm sóc sức khỏe
orchard,rice paddy,field$,sowing,sickle,plow|Harvest season=Mùa gặt
zoo,aquarium,safari park|Animal encounters=Gặp động vật
ferris wheel,roller coaster,amusement park|Thrills=Cảm giác mạnh
pagoda,church,temple|Worship=Thờ phụng
hotel,hostel,motel,resort,villa|Overnight booking=Đặt chỗ qua đêm
passport,visa,id card,boarding pass,ticket|Document check=Kiểm tra giấy tờ
backpack,suitcase,duffel bag,carry on|Packing=Đóng hành lý
bicycle,motorcycle,motorbike,scooter,bike|Two wheels=Hai bánh
^car$,sports car,electric car,^taxi$,sedan,suv,truck|Steering wheel=Vô lăng
traffic light,red light,crosswalk,roundabout|Intersection=Giao lộ
airplane,helicopter,glider,hot air balloon,parachute,drone,fighter jet|Flying=Bay trên trời
boat,ship,ferry,raft,canoe,sailboat|Floating=Nổi trên nước
train$,tram,subway|Tracks=Đường ray
layover,boarding gate,takeoff,baggage claim,customs|Airport=Sân bay
tent,hammock,sleeping bag,sleeping mat|Outdoor sleep=Ngủ ngoài trời
campfire,firewood,matches|Flames=Ngọn lửa
earth,mars,venus,saturn,neptune,mercury,jupiter,uranus|Planet=Hành tinh
^sun$,moon,eclipse|Day and night=Ngày và đêm
astronaut,space suit,space station,moon landing|Zero gravity=Không trọng lực
^light$,refraction,reflection,^mirror$,lens|Optics=Quang học
electricity,battery,solar panel,voltage,conductor|Circuit=Mạch điện
atom,molecule,proton,neutron,electron|Microscopic=Vi mô
oxygen,nitrogen,helium,carbon dioxide|Invisible gas=Khí vô hình
eye,ear,nose,mouth,cheek,forehead,eyebrow|Face=Khuôn mặt
hand,wrist,thumb,finger,elbow|Upper limb=Chi trên
^gold$,^silver$,platinum,^diamond$,emerald,sapphire,ruby|Jeweler=Thợ kim hoàn
claw,paw,fang,fur,whiskers,mane|Mammals=Động vật có vú
frog,toad,tadpole,salamander|Amphibian=Lưỡng cư
carp,catfish,tilapia|Gills=Mang
hiking,^climbing$,mountaineering,mountain biking|Steep trail=Đường dốc
rafting,rowing,surfing,snorkeling,water skiing|Splashes=Nước bắn tung tóe
skiing,sledding,ice skating|Winter sports=Thể thao mùa đông
sunburn,sunbathing,sunglasses,sun hat,beach umbrella|Sunscreen=Kem chống nắng
surfboard,life jacket,lifeguard,inflatable ring|Waves=Sóng
shovel,garden fork,compost,topsoil,seedling|Soil=Đất trồng
watering,sprinkler,garden hose|Thirsty plants=Cây khát nước
^north$,^south$,^east$,^west$,northeast,^northwest$|Compass=La bàn
second,minute,hour,stopwatch,alarm clock|Ticking=Tích tắc
monday,tuesday,friday,saturday,sunday,weekday|Days of the week=Các ngày trong tuần
^red$|Fire engine=Xe cứu hỏa|Strawberries=Dâu tây
^blue$|Clear sky=Trời quang|Deep water=Nước sâu
^yellow$|Sunflowers=Hoa hướng dương|Sunshine=Ánh nắng
^green$|Fresh grass=Cỏ non
^black$|Midnight=Nửa đêm
^white$|Fresh snow=Tuyết mới
recycling,reusing,paper bag,cloth bag,metal straw,glass bottle|Less plastic=Giảm nhựa
smog,air pollution,exhaust fumes|Dirty air=Không khí bẩn
circle,oval,spiral|Curved line=Đường cong
square,rectangle|Four corners=Bốn góc
cube,cone,cylinder,sphere|Three dimensions=Ba chiều
`,
}

const pick = (xs) => xs[randomInt(xs.length)]
const keyFor = (word) => word.map(normalize).join('|')
const table = (text) =>
  text
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((row) => {
      const [key, ...phrases] = row.split('|')
      return [key, phrases.map((phrase) => phrase.split('='))]
    })
const contexts = new Map(table(scenes))
const cues = Object.fromEntries(
  Object.entries(associations).map(([topic, rows]) => [
    topic,
    table(rows).map(([words, phrases]) => [
      new RegExp('\\b(?:' + words.split(',').join('|') + ')\\b'),
      phrases,
    ]),
  ]),
)
const generic = [
  ['First impressions', 'Ấn tượng ban đầu'],
  ['Reminds me of school', 'Gợi nhớ thời đi học'],
  ['Easy to picture', 'Dễ hình dung'],
  ['A childhood memory', 'Một kỷ niệm tuổi thơ'],
  ['I can almost see it', 'Mình hình dung ra rồi'],
]
const labels = new Map()
const groups = categories.map((c) => ({
  context: contexts.get(c.name[0]) ?? generic,
  cards: new Map(),
  answers: new Set(),
}))
// Build from the published vocabulary only. A word with multiple possible
// partners must be safe alongside any of them, independently of the actual deal.
for (const { cat, words } of pairsData) {
  const group = groups[cat]
  for (const word of words) {
    const key = keyFor(word)
    for (const part of word) group.answers.add(normalize(part))
    if (!group.cards.has(key)) {
      const term = normalize(word[0])
      const hints = (cues[categories[cat].group] || [])
        .filter(([match]) => match.test(term))
        .flatMap(([, h]) => h)
      const card = { word, cat, hints, blocked: new Set() }
      group.cards.set(key, card)
      if (!labels.has(key)) labels.set(key, [])
      labels.get(key).push(card)
    }
    const card = group.cards.get(key)
    for (const term of words.flat()) card.blocked.add(normalize(term))
  }
}

// Hidden categories can share a printed label. A clue must be safe for
// every possible pairing of that label.
for (const cards of labels.values()) {
  if (cards.length < 2) continue
  const forbidden = new Set(cards.flatMap((card) => [...card.blocked]))
  for (const card of cards) card.blocked = forbidden
}

const stop = new Set(
  'the a an to my with in and on of at is it for by from i your its this that nhu mot la co cua sau va khi trong ra duoc nay cho de'.split(
    ' ',
  ),
)
const tokens = (phrase) =>
  normalize(phrase)
    .split(' ')
    .filter((s) => s.length >= 2 && !stop.has(s))
// Public clue words vote for likely categories and then for individual answers.
// No room, hidden category setting, deal, role, or other private hand is needed.
const topics = new Map()
const facts = new Map()
const associationsByPhrase = new Map()
function index(map, item, phrases) {
  for (const term of new Set(phrases.flat().flatMap(tokens))) {
    if (!map.has(term)) map.set(term, new Set())
    map.get(term).add(item)
  }
}
for (const [cat, group] of groups.entries()) {
  index(topics, cat, [...group.context, categories[cat].name])
  for (const card of group.cards.values()) {
    index(topics, cat, [...card.hints, card.word])
    index(facts, card, [...card.hints, card.word])
    for (const phrase of card.hints.flat()) {
      const text = normalize(phrase)
      if (!associationsByPhrase.has(text)) associationsByPhrase.set(text, new Set())
      associationsByPhrase.get(text).add(card)
    }
  }
}
const clueLines = (clues) =>
  clues
    .slice(-60)
    .flatMap((c) => [c.text, c.translation])
    .filter((t) => typeof t === 'string' && t.trim())
function infer(cat, lines) {
  const known = Number.isInteger(cat) && groups[cat]
  const votes = new Map(),
    scores = new Map()
  for (const line of lines) {
    const exact = associationsByPhrase.get(normalize(line))
    if (exact)
      for (const card of exact) {
        if (known && card.cat !== cat) continue
        scores.set(card, (scores.get(card) || 0) + 2)
      }
    for (const term of new Set(tokens(line))) {
      const related = topics.get(term)
      if (!known && related)
        for (const id of related) {
          votes.set(id, (votes.get(id) || 0) + 1 / related.size)
        }
      const matches = facts.get(term)
      if (matches)
        for (const item of matches) {
          if (known && item.cat !== cat) continue
          scores.set(item, (scores.get(item) || 0) + 1 / Math.sqrt(matches.size))
        }
    }
  }
  if (!known) {
    const bestCard = new Map()
    for (const [card, score] of scores) {
      bestCard.set(card.cat, Math.max(bestCard.get(card.cat) || 0, score))
    }
    for (const [id, score] of bestCard) votes.set(id, (votes.get(id) || 0) + score)
    if (!votes.size) return null
  }
  const best = (map) => {
    const max = Math.max(...map.values())
    return pick([...map].filter(([, s]) => s === max).map(([i]) => i))
  }
  const group = known || groups[best(votes)]
  return best(new Map([...group.cards.values()].map((card) => [card, scores.get(card) || 0])))
}

export function ghostGuess({ cat, clues = [] }) {
  const guessed = infer(cat, clueLines(clues))
  return (guessed || pick([...pick(groups).cards.values()])).word[0]
}

const frames = [
  ['I picture ', 'Mình hình dung '],
  ['Reminds me of ', 'Gợi nhớ đến '],
  ['My first thought was ', 'Đầu tiên mình nghĩ đến '],
  ['I’d draw ', 'Mình sẽ vẽ '],
  ['Makes me think of ', 'Khiến mình liên tưởng đến '],
]
// Recognize only a whole association attached to this seat's own term.
// A shared setting (e.g. “market stall”) is never evidence on its own.
export function clueMatches({ cat, secret }, clue) {
  if (!secret?.word || !clue) return false
  const key = keyFor(secret.word)
  const own = groups[cat]?.cards.get(key) || labels.get(key)?.[0]
  if (!own) return false
  const lines = clueLines([clue]).map(normalize)
  return own.hints.some((hint) => hint.some((s) => lines.includes(normalize(s))))
}

export function botClue({ cat, secret, clues = [] }) {
  const lines = clueLines(clues)
  const word = secret?.word
  const key = word && keyFor(word)
  const own = word && (groups[cat]?.cards.get(key) || labels.get(key)?.[0])
  const card = own || (word ? null : infer(cat, lines))
  const group = groups[card?.cat ?? cat]
  const context = group?.context || generic
  const used = new Set(lines.map(normalize))
  // The Ghost knows no pair. Avoid every label from the visible or inferred topic.
  const blocked = word ? own?.blocked || new Set(word.map(normalize)) : group?.answers || []
  const safe = (phrase) =>
    phrase.every((part) => {
      const normal = normalize(part)
      if (!normal || used.has(normal) || part.length > 90) return false
      for (const term of blocked) {
        if (
          term &&
          (term.length >= 4 ? normal.includes(term) : (' ' + normal + ' ').includes(' ' + term + ' '))
        )
          return false
      }
      return true
    })
  const specific = card?.hints.filter(safe) || []
  const broad = context.filter(safe)
  // Use the closer associations first. A Ghost has to bluff from public context.
  if (own && specific.length) return [...pick(specific)]
  if (broad.length) return [...pick(broad)]
  if (specific.length) return [...pick(specific)]
  for (const lead of frames) {
    const fresh = [...(card?.hints || []), ...context]
      .map((pair) => pair.map((s, i) => lead[i] + s[0].toLowerCase() + s.slice(1)))
      .filter(safe)
    if (fresh.length) return pick(fresh)
  }
  used.clear()
  const spare = [...context, ...generic].filter(safe)
  return [...pick(spare.length ? spare : generic)]
}
