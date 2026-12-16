# 새라 잉글리쉬 중1~중3 영어 레벨 테스트 생성기 (HTML) — PDF는 make-pdf.js로
import html, pathlib
OUT = pathlib.Path(__file__).parent
C = "①②③④⑤"

def q(text, opts, ans, box=None):
    return dict(text=text, opts=opts, ans=ans, box=box)

TESTS = {
 1: dict(focus="be동사·일반동사·현재진행·과거·조동사 can·의문사", sections=[
  ("어휘", None, [
   q("다음 중 반대말끼리 짝지어지지 <u>않은</u> 것은?", ["hot – cold","tall – short","happy – sad","fast – quick","old – new"], 4),
   q("빈칸에 알맞은 말은?<br><i>I wash my hands with ______ and water.</i>", ["soap","rice","paper","milk","sand"], 1),
   q("다음 중 성격이 <u>다른</u> 하나는?", ["Monday","Friday","Sunday","March","Tuesday"], 4),
   q("다음 설명에 해당하는 장소는?<br><i>a place where you can borrow books</i>", ["hospital","library","bakery","bank","museum"], 2),
   q("두 단어의 관계가 나머지와 <u>다른</u> 것은?", ["child – children","man – men","foot – feet","tooth – teeth","big – bigger"], 5),
  ]),
  ("문법", None, [
   q("빈칸에 알맞은 말은?<br><i>My brother and I ______ in the same class.</i>", ["am","is","are","be","was"], 3),
   q("빈칸에 알맞은 말은?<br><i>She ______ to school every day.</i>", ["walk","walks","walking","is walk","to walk"], 2),
   q("다음 중 어법상 <u>어색한</u> 문장은?", ["He doesn't like carrots.","Do you have a pen?","She don't play the piano.","They are my friends.","It is very cold today."], 3),
   q("다음 문장을 의문문으로 바르게 바꾼 것은?<br><i>Tom plays soccer after school.</i>", ["Do Tom plays soccer after school?","Does Tom play soccer after school?","Does Tom plays soccer after school?","Is Tom play soccer after school?","Do Tom play soccer after school?"], 2),
   q("대화의 빈칸에 알맞은 말은?<br><i>A: What are you doing now?<br>B: I ______ a letter.</i>", ["write","writes","am writing","wrote","was write"], 3),
   q("동사의 과거형이 <u>잘못된</u> 것은?", ["go – went","eat – ate","see – saw","buy – buyed","make – made"], 4),
   q("빈칸에 알맞은 말은?<br><i>______ there any milk in the fridge?</i>", ["Are","Is","Do","Does","Am"], 2),
   q("다음 문장과 뜻이 같은 것은?<br><i>She is able to speak three languages.</i>", ["She can speak three languages.","She must speak three languages.","She will speak three languages.","She may speak three languages.","She should speak three languages."], 1),
   q("다음 중 바른 명령문은?", ["Is quiet, please.","Don't runs in the hall.","Be careful!","Not touch it.","Opens the window."], 3),
   q("대화의 빈칸에 알맞은 말은?<br><i>A: ______ do you go to bed?<br>B: At ten o'clock.</i>", ["What","Who","Where","When","Why"], 4),
  ]),
  ("독해", "Hi, I'm Mina. I am 14 years old. I live in Busan with my parents and my little brother, Jiho. Every Saturday, my family goes to the beach near our house. My father likes fishing, and my mother likes reading books under an umbrella. Jiho and I build sand castles. Last Saturday, it rained, so we stayed home and played board games. It was fun, too!", [
   q("[16~18] 글의 내용과 일치하지 <u>않는</u> 것은?", ["미나는 14살이다.","미나는 부산에 산다.","미나에게는 남동생이 있다.","가족은 매주 일요일 해변에 간다.","지난 토요일에는 집에 있었다."], 4),
   q("미나의 어머니가 해변에서 하는 일은?", ["낚시하기","수영하기","책 읽기","모래성 쌓기","보드게임 하기"], 3),
   q("지난 토요일에 가족이 집에 머문 이유는?", ["아버지가 아파서","비가 와서","너무 더워서","숙제가 많아서","손님이 와서"], 2),
  ]),
  ("독해", "<b>School Book Fair</b><br>Date: Friday, June 14<br>Time: 9:00 a.m. – 3:00 p.m.<br>Place: School Gym<br>All books are 30% off!<br>* Please bring your student card.", [
   q("[19~20] 안내문의 내용과 일치하는 것은?", ["토요일에 열린다.","도서관에서 열린다.","오후 5시에 끝난다.","모든 책이 30% 할인된다.","입장료를 내야 한다."], 4),
   q("행사에 가져가야 할 것은?", ["학생증","도시락","체육복","우산","책가방"], 1),
  ]),
 ]),
 2: dict(focus="to부정사·동명사·현재완료·수동태·비교급·관계대명사·접속사", sections=[
  ("어휘", None, [
   q("다음 영영풀이에 해당하는 단어는?<br><i>to make something better</i>", ["improve","destroy","borrow","forget","arrive"], 1),
   q("빈칸에 알맞은 말은?<br><i>I was so ______ that I fell asleep during the movie.</i>", ["excited","tired","angry","hungry","surprised"], 2),
   q("밑줄 친 단어와 뜻이 가장 비슷한 것은?<br><i>The test was very <u>difficult</u>.</i>", ["easy","hard","simple","short","boring"], 2),
   q("두 단어의 관계가 같도록 빈칸에 알맞은 말은?<br><i>careful : careless = possible : ______</i>", ["possibly","impossible","unpossible","possibility","dispossible"], 2),
   q("빈칸에 공통으로 알맞은 말은?<br><i>• Please turn ______ the light. It's too dark.<br>• He put ______ his coat and went out.</i>", ["off","on","up","in","out"], 2),
  ]),
  ("문법", None, [
   q("빈칸에 알맞은 말은?<br><i>I want ______ a doctor in the future.</i>", ["be","being","to be","to being","been"], 3),
   q("빈칸에 알맞은 말은?<br><i>She enjoys ______ pictures.</i>", ["draw","to draw","drawing","draws","drew"], 3),
   q("빈칸에 알맞은 말은?<br><i>I ______ in Seoul since 2020.</i>", ["live","lived","am living","have lived","will live"], 4),
   q("다음 중 어법상 <u>어색한</u> 문장은?", ["Have you ever been to Jeju?","I have already finished my homework.","He has visited Japan last year.","They have known each other for ten years.","She has just arrived."], 3),
   q("다음 문장을 수동태로 바르게 바꾼 것은?<br><i>Many people love this song.</i>", ["This song loved by many people.","This song is loved by many people.","This song is loving by many people.","This song was loved many people.","This song loves by many people."], 2),
   q("빈칸에 알맞은 말은?<br><i>This bag is ______ than that one.</i>", ["heavy","heavier","heaviest","more heavy","most heavy"], 2),
   q("빈칸에 알맞은 말은?<br><i>I have a friend ______ lives in Canada.</i>", ["who","which","what","whose","whom"], 1),
   q("빈칸에 들어갈 말이 순서대로 바르게 짝지어진 것은?<br><i>• ______ it rains tomorrow, we will stay home.<br>• I didn't go out ______ I had a cold.</i>", ["If – because","When – so","Because – if","Though – but","If – so"], 1),
   q("다음 중 어법상 바른 문장은?", ["He made me happily.","She gave a present me.","My mom told me to clean my room.","I want you go home.","The news made them sadly."], 3),
   q("빈칸에 알맞은 말은?<br><i>It is important ______ breakfast every day.</i>", ["eat","eats","to eat","ate","eaten"], 3),
  ]),
  ("독해", "Have you ever heard of \"digital detox\"? It means taking a break from smartphones and computers for a while. Many teenagers spend more than five hours a day on their phones. This can cause problems such as poor sleep and eye pain. Doing a digital detox is not difficult. First, turn off your phone one hour before going to bed. Second, try to spend time outside with friends instead of chatting online. You will feel healthier and happier.", [
   q("[16~18] 글의 주제로 가장 알맞은 것은?", ["스마트폰의 역사","디지털 디톡스의 의미와 방법","친구를 사귀는 방법","온라인 채팅의 장점","올바른 수면 자세"], 2),
   q("글에서 디지털 디톡스 방법으로 제시된 것은?", ["잠자기 한 시간 전에 휴대전화 끄기","휴대전화 새로 사기","하루 다섯 시간 운동하기","친구와 온라인으로 대화하기","컴퓨터로 숙제하기"], 1),
   q("글의 내용과 일치하지 <u>않는</u> 것은?", ["디지털 디톡스는 기기 사용을 잠시 쉬는 것이다.","많은 십대가 하루 5시간 넘게 휴대전화를 쓴다.","휴대전화를 많이 쓰면 눈이 아플 수 있다.","디지털 디톡스는 하기 매우 어렵다.","밖에서 친구들과 시간을 보내라고 권한다."], 4),
  ]),
  ("독해", "Dear Ms. Kim,<br>I'm sorry, but I can't come to the science club meeting this Wednesday. I have to visit my grandmother in the hospital. Could you tell me what we will do at the meeting? I will finish any homework by next week.<br>Thank you.<br>Junho", [
   q("[19~20] 글을 쓴 목적으로 가장 알맞은 것은?", ["병문안에 초대하려고","모임에 못 간다고 알리려고","과학 숙제를 질문하려고","동아리에 가입하려고","감사 인사를 전하려고"], 2),
   q("준호가 모임에 갈 수 없는 이유는?", ["몸이 아파서","숙제가 많아서","할머니를 찾아뵈어야 해서","여행을 가서","다른 동아리 모임이 있어서"], 3),
  ]),
 ]),
 3: dict(focus="관계대명사 what·분사·분사구문·가정법·과거완료·간접의문문·관계부사", sections=[
  ("어휘", None, [
   q("다음 영영풀이에 해당하는 단어는?<br><i>to say no to an offer or a request</i>", ["accept","refuse","allow","suggest","explain"], 2),
   q("빈칸에 알맞은 말은?<br><i>The scientist made an important ______ that changed the world.</i>", ["discovery","discover","discovered","discovering","discovers"], 1),
   q("밑줄 친 단어와 뜻이 가장 가까운 것은?<br><i>We must <u>protect</u> the environment.</i>", ["harm","save","waste","ignore","build"], 2),
   q("빈칸에 공통으로 알맞은 말은?<br><i>• Don't give ______. You can do it!<br>• She looked ______ the word in the dictionary.</i>", ["up","in","off","out","on"], 1),
   q("다음 중 품사가 나머지와 <u>다른</u> 것은?", ["kindness","happiness","friendly","freedom","health"], 3),
  ]),
  ("문법", None, [
   q("빈칸에 알맞은 말은?<br><i>______ he said was true.</i>", ["That","What","Which","Who","It"], 2),
   q("빈칸에 알맞은 말은?<br><i>Look at the ______ baby in the bed.</i>", ["sleep","sleeps","sleeping","slept","to sleep"], 3),
   q("빈칸에 알맞은 말은?<br><i>If I ______ rich, I would travel around the world.</i>", ["am","be","were","have been","will be"], 3),
   q("빈칸에 들어갈 말이 순서대로 바르게 짝지어진 것은?<br><i>When I arrived at the station, the train ______ already ______.</i>", ["has – left","had – left","was – leaving","is – left","have – leave"], 2),
   q("두 문장을 한 문장으로 바르게 바꾼 것은?<br><i>Do you know? + Where does she live?</i>", ["Do you know where does she live?","Do you know where she lives?","Do you know where she does live?","Do you know she lives where?","Do you know where lives she?"], 2),
   q("밑줄 친 부분을 분사구문으로 바르게 바꾼 것은?<br><i><u>Because I was tired</u>, I went to bed early.</i>", ["Being tired,","Tired being,","Was tired,","To be tired,","I being tired,"], 1),
   q("다음 문장과 뜻이 같은 것은?<br><i>He is so young that he can't drive a car.</i>", ["He is young enough to drive a car.","He is too young to drive a car.","He is too young not to drive a car.","He is so young to drive a car.","He is young so that he can drive a car."], 2),
   q("다음 중 어법상 <u>어색한</u> 문장은?", ["This is the house where I was born.","I remember the day when we first met.","That's the reason why I was late.","This is the way how he solved it.","Tell me the place where you found it."], 4),
   q("빈칸에 알맞은 말은?<br><i>It was kind ______ you to help me.</i>", ["for","of","to","with","by"], 2),
   q("빈칸에 알맞은 말은?<br><i>I'm looking forward to ______ you again.</i>", ["see","seeing","saw","to seeing","be seen"], 2),
  ]),
  ("독해", "Every year, millions of tons of plastic end up in the ocean. Sea animals often mistake plastic bags for food, and many of them die as a result. Some scientists believe that by 2050 there will be more plastic than fish in the ocean. What can we do? First, we can carry our own bags and bottles. Second, we can refuse plastic straws when we order drinks. <u>These</u> may seem like small actions, but if everyone takes part, they can make a big difference.", [
   q("[16~18] 글의 주제로 가장 알맞은 것은?", ["바다 생물의 종류","바다의 플라스틱 오염과 줄이는 노력","과학자들의 연구 방법","음료를 주문하는 방법","2050년의 기후 변화"], 2),
   q("글의 내용과 일치하지 <u>않는</u> 것은?", ["매년 수백만 톤의 플라스틱이 바다로 간다.","바다 동물은 비닐봉지를 먹이로 착각하기도 한다.","2050년에는 물고기가 플라스틱보다 많을 것이다.","자기 가방과 병을 들고 다니자고 한다.","작은 행동도 큰 변화를 만들 수 있다."], 3),
   q("밑줄 친 <u>These</u>가 가리키는 것은?", ["플라스틱을 만드는 일","개인 가방·병 쓰기와 빨대 거절하기","바다를 청소하는 일","과학자들의 연구","물고기를 보호하는 법"], 2),
  ]),
  ("독해", "Many people think that failure is something bad. However, failure can be a good teacher. When Thomas Edison was making the light bulb, he failed thousands of times. But he said, \"I have not failed. I've just found 10,000 ways that won't work.\" Like Edison, we can ______ from our mistakes.", [
   q("[19~20] 빈칸에 들어갈 말로 가장 알맞은 것은?", ["learn","run away","hide","suffer","escape"], 1),
   q("글의 요지로 가장 알맞은 것은?", ["실패는 무조건 피해야 한다.","실패에서도 배울 수 있다.","에디슨은 운이 좋았다.","전구는 만들기 쉽다.","실수는 숨기는 것이 좋다."], 2),
  ]),
 ]),
}

# 서술형: (종류, 문제, 정답, 채점 메모)
ARR, FIX, WR = "주어진 말을 바르게 배열하여 우리말과 같은 뜻의 문장을 쓰시오.", "어법상 <u>틀린</u> 부분을 찾아 바르게 고쳐 문장 전체를 다시 쓰시오.", "우리말과 같은 뜻이 되도록 조건에 맞게 영작하시오."
WRITING = {
 1: [(ARR, "너희 아버지는 무슨 일을 하시니?<br><i>( does / what / your father / do )</i>", "What does your father do?", ""),
     (ARR, "그녀는 지금 숙제를 하고 있다.<br><i>( doing / she / her homework / is / now )</i>", "She is doing her homework now.", "Now she is doing her homework. 도 정답"),
     (FIX, "<i>My sister don't like milk.</i>", "My sister doesn't like milk.", "does not 도 정답"),
     (FIX, "<i>There is three books on the desk.</i>", "There are three books on the desk.", ""),
     (WR, "너는 피아노를 칠 수 있니?<br>조건: can을 사용할 것, 5단어로 쓸 것", "Can you play the piano?", "")],
 2: [(ARR, "나는 오늘 밤에 할 숙제가 많다.<br><i>( have / homework / a lot of / to do / I / tonight )</i>", "I have a lot of homework to do tonight.", ""),
     (ARR, "이 사진은 우리 아빠가 찍었다.<br><i>( was / by / this picture / taken / my dad )</i>", "This picture was taken by my dad.", ""),
     (FIX, "<i>I have lived here since five years.</i>", "I have lived here for five years.", ""),
     (FIX, "<i>Swimming in the river are dangerous.</i>", "Swimming in the river is dangerous.", ""),
     (WR, "나는 제주도에 가 본 적이 있다.<br>조건: 현재완료와 been을 사용할 것, 6단어로 쓸 것", "I have been to Jeju Island.", "I've been to Jeju Island. 는 단어 수가 달라도 정답 처리")],
 3: [(ARR, "내가 원하는 것은 새 자전거이다.<br><i>( want / what / is / I / a new bike )</i>", "What I want is a new bike.", ""),
     (ARR, "그 소식을 듣고, 그녀는 울기 시작했다.<br><i>( the news / hearing / she / to cry / started )</i>", "Hearing the news, she started to cry.", "쉼표 빠져도 정답 처리"),
     (FIX, "<i>If I have a car, I would drive you home.</i>", "If I had a car, I would drive you home.", ""),
     (FIX, "<i>I don't know where does he live.</i>", "I don't know where he lives.", "두 곳(does 삭제, lives) 모두 고쳐야 정답"),
     (WR, "그는 너무 피곤해서 걸을 수 없었다.<br>조건: too ~ to를 사용할 것, 6단어로 쓸 것", "He was too tired to walk.", "")],
}

CSS = """
@page{size:A4;margin:14mm 15mm 18mm}
*{box-sizing:border-box}
body{font-family:'Noto Sans KR',sans-serif;color:#111;font-size:10pt;line-height:1.45;margin:0}
.serif{font-family:'Noto Serif KR',serif}
header{border-top:3px solid #111;border-bottom:1px solid #111;padding:10px 0 8px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:flex-end}
h1{font-family:'Noto Serif KR',serif;font-size:20pt;margin:0;letter-spacing:-.5px}
.sub{font-size:9.5pt;color:#444}
.info{width:100%;border-collapse:collapse;margin-bottom:12px;font-size:10pt}
.info td{border:1px solid #111;padding:6px 8px;height:30px}
.info td.k{background:#eee;width:9%;text-align:center;font-weight:700}
.guide{font-size:9pt;color:#333;margin:0 0 10px}
.cols{column-count:2;column-gap:9mm;column-rule:1px solid #bbb}
h2{font-size:11pt;background:#111;color:#fff;display:inline-block;padding:1px 10px;margin:4px 0 8px;break-after:avoid}
.box{border:1px solid #111;padding:8px 10px;margin:0 0 10px;font-family:'Noto Serif KR',serif;font-size:10pt;line-height:1.65;break-inside:avoid}
.q{break-inside:avoid;margin:0 0 9px}
.q .t{margin:0 0 4px}.q b.n{margin-right:4px}
.q i{font-family:'Noto Serif KR',serif;font-style:normal}
.q ol{list-style:none;padding:0 0 0 14px;margin:0}
.q li{margin:1px 0}
.q ol.row li{display:inline-block;min-width:30%;margin-right:2%}
.box-wrap{break-inside:avoid}
.page-break{break-before:page}
table.key{border-collapse:collapse;width:100%;margin:6px 0 14px;text-align:center}
table.key td,table.key th{border:1px solid #111;padding:5px}
table.key th{background:#eee}
table.lv{border-collapse:collapse;width:100%;margin:6px 0 14px}
table.lv td,table.lv th{border:1px solid #111;padding:7px 9px;vertical-align:top}
table.lv th{background:#eee}
.memo{border:1px solid #111;height:52mm;padding:8px;font-size:9.5pt;color:#555}
h3{font-size:12pt;margin:14px 0 4px}
.w{break-inside:avoid;margin:0 0 30px;font-size:11pt}
.w .t{margin:0 0 2px}.w i{font-family:'Noto Serif KR',serif;font-style:normal}
.w .p{margin:0 0 4px 18px}
.w .line{border-bottom:1px solid #111;height:36px;margin-left:18px}
.wrap-w{margin-top:14px;border-top:2px solid #111;padding-top:8px}
table.key td.l{text-align:left}
"""

def render(g, t):
    out, n = [], 0
    for name, box, qs in t["sections"]:
        head = f"<h2>{name}</h2>"  # 제목은 첫 문항(또는 지문)과 한 덩어리로 묶어 단 끝에 혼자 남지 않게
        if box: out.append(f'<div class="box-wrap">{head}<div class="box">{box}</div></div>'); head = ""
        for x in qs:
            n += 1
            short = max(len(o) for o in x["opts"]) <= 14
            opts = "".join(f"<li>{C[i]} {html.escape(o)}</li>" for i, o in enumerate(x["opts"]))
            out.append(f'<div class="q">{head}<p class="t"><b class="n">{n}.</b>{x["text"]}</p><ol class="{"row" if short else ""}">{opts}</ol></div>'); head = ""
    answers = [x["ans"] for _, _, qs in t["sections"] for x in qs]
    assert len(answers) == 20 and all(1 <= a <= 5 for a in answers)
    key = "".join(f"<th>{i}</th>" for i in range(1, 11)), "".join(f"<td>{C[a-1]}</td>" for a in answers[:10]), \
          "".join(f"<th>{i}</th>" for i in range(11, 21)), "".join(f"<td>{C[a-1]}</td>" for a in answers[10:])
    ws = WRITING[g]
    assert len(ws) == 5
    wq = "".join(f'<div class="w"><p class="t"><b>{21+i}.</b> {k}</p><p class="p">{q_}</p><div class="line"></div><div class="line"></div></div>' for i, (k, q_, a, m) in enumerate(ws))
    wkey = "".join(f'<tr><td>{21+i}</td><td class="l">{a}</td><td class="l">{m}</td></tr>' for i, (k, q_, a, m) in enumerate(ws))
    return f"""<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">
<title>새라 잉글리쉬 영어 레벨 테스트 Level {g}</title>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;700&family=Noto+Serif+KR:wght@400;700&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body>
<header><div><h1>영어 레벨 테스트 Level {g}</h1><div class="sub">평가 범위: {t['focus']}</div></div>
<div class="sub">객관식 20문항 · 서술형 5문항<br>각 4점 · 50분</div></header>
<table class="info"><tr><td class="k">이름</td><td></td><td class="k">학교</td><td></td><td class="k">날짜</td><td></td><td class="k">점수</td><td style="text-align:right">/ 100</td></tr></table>
<p class="guide">※ 각 문항의 알맞은 답을 하나만 고르세요. 모르는 문제는 비워 두지 말고 가장 가까운 답을 고르세요.</p>
<div class="cols">{''.join(out)}</div>
<div class="page-break"></div>
<header><div><h1>서술형 (21~25번)</h1><div class="sub">답을 문장으로 쓰세요. 각 4점</div></div></header>
{wq}

<div class="page-break"></div>
<header><div><h1>정답 및 채점표</h1><div class="sub">Level {g} · 상담용 (학생에게 배부하지 마세요)</div></div></header>
<table class="key"><tr>{key[0]}</tr><tr>{key[1]}</tr><tr>{key[2]}</tr><tr>{key[3]}</tr></table>
<h3>서술형 정답</h3>
<table class="key"><tr><th style="width:8%">번호</th><th>정답</th><th style="width:32%">채점 참고</th></tr>{wkey}</table>
<p class="sub">※ 서술형은 문장 전체가 맞아야 4점(부분 점수 없음). 대소문자·마침표 실수는 감점하지 않습니다.</p>
<h3>영역별 점수</h3>
<table class="key"><tr><th>어휘 (1~5번)</th><th>문법 (6~15번)</th><th>독해 (16~20번)</th><th>서술형 (21~25번)</th><th>총점</th></tr>
<tr><td style="height:34px">/ 20</td><td>/ 40</td><td>/ 20</td><td>/ 20</td><td>/ 100</td></tr></table>
<h3>상담 메모</h3>
<div class="memo">약한 영역 / 학습 습관 / 희망 수업 요일·시간:</div>
</body></html>"""

MARK = '<div class="page-break"></div>\n<header><div><h1>정답 및 채점표'
for g, t in TESTS.items():
    doc = render(g, t)
    test, key = doc.split(MARK)  # 시험지와 정답지를 다른 파일로
    head = doc[:doc.index("<body>") + 6]
    (OUT / f"sarah-english-level-test-L{g}.html").write_text(test + "</body></html>", encoding="utf-8")
    (OUT / f"sarah-english-answer-L{g}.html").write_text(head + '\n<header><div><h1>정답 및 채점표' + key, encoding="utf-8")
print("ok")
