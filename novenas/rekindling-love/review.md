# Review: rekindling-love (text, portraits, credits; day pictures not yet reviewed)

Reviewer: fresh helper, 2026-11-30. Scripture matches verses.json exactly; check_verses.py: OK except the 2 expected quote-mark DIFFs. Field lengths, digits/words, Memorare (Marian), Day 9 step, "Praying with others" tip and intercessor spread (Mary 1, Zélie 4, Louis 6, P&A 8, all on 9) all pass. CCC 1603 (section I page) and 1644 ("grow continually in their communion through day-to-day fidelity to their marriage promise") confirmed on vatican.va; paraphrases on Day 2 and Day 6 are faithful.

## MUST-FIX
None.

## SHOULD-FIX
1. `days[5].refl`: "Warmth often follows faithful choices, though not always on our timetable" reads as "it always comes back, just later": a soft promise. Make it "though not always, and not on our timetable." (fix entry)
2. `days[8].more`: "Our story together is not finished" presumes the couple stays together, which clashes with Day 7's honest discernment for dating couples. Drop "together". (fix entry)

## NIT
3. `days[5].more`: "honored her gifts and her work above his own" reads a motive into Louis's choice; her lace business was simply thriving. Suggest "a quiet, practical choice that honored her gifts and her work." (fix entry)
4. `days[0].prayer`: "a young couple": John 2 doesn't say they were young; "a newly married couple". (fix entry)
5. `tips[2].p`: the fixed tip says "if you pray alone, say “I”", but this novena means for one partner to pray "we" for both (plan). Add "keeping the “we”". (fix entry)
6. `novenas/rekindling-love/sources.md`: 1644 is not on the "same page" as 1603 (sections I and V of article 7); the note saying the priscilla-aquila `alt` is a placeholder is out of date. (fix entries)

## Judged and fine (no change)
- Quote-mark edges: Jeremiah 2:2 (the opening mark is left off because the speech runs on to v3) and Song 2:15 (the closing mark is left off because the speech opens at 2:10). Both follow the PROJECT_LOG rule "Quote marks at a passage edge" (precedent Luke 1:76–79) and both end on a full sentence. sources.md records both. Song 2:15 is modest, and "the lovers ask" fits "Catch us".
- Day 7 (`days[6]` more/prayer/step and `tips[2]`): discernment is offered only to people who are dating or engaged. For married couples the text says "our covenant is for life" and asks "how to love each other better now". It never suggests that a married couple should discern leaving. "Free us from rash decisions" is a good guard.
- Day 6 chaste line (`days[5].prayer`): there is exactly one optional line, it is marked as for married couples, and it is chaste. No other sexual content appears anywhere ("a touch" and "a hand on the shoulder" are innocent).
- Safety line (`tips[1].p`): it appears once, is plain, and points to safety and to a priest, counselor or trusted person. This is consistent with CCC 2383 and does not counsel divorce.
- Saint facts: these match notes.md (married 1858; Louis gave up his own trade, with no year given; Zélie died at 45, mother of nine; P&A details from Acts 18, Rom 16 and 1 Cor 16; Roman Martyrology 8 July, which is also printed on the Callot etching). No UNCONFIRMED item is used, and Zélie's letters are paraphrased, not quoted.
- Portraits: Louis and Zélie (reused) are fine. The Callot etching is modest and shows the whole print with its lettering. The face crop is Priscilla's head: line-drawn and small, but readable.
- Credits: the Callot title, date (1636, published after his death) and Met match the Commons fields (CC0). The line ends "Public domain." without "via Wikimedia Commons", as in finding-love, because the Lisieux photos do not come from Commons. That is acceptable.

## Pictures (second pass, art.json; fixes in review-fixes-2.json)
Every credit (artist, title, year) matches its Commons fields, including "Jan van der Venne" (the file name says "van de"). `place` is left blank throughout, as the rule asks. Every work is public domain or CC0. All pictures are modest in the crop and in the whole picture. No face is cut except at the frame edges in Day 1 and Day 4, which are minor background faces.
7. NIT `days[0].look` (art.json): "her son … to him" should be "her Son … to Him", matching this novena's text. (fix)
8. NIT `days[0].alt`: "servants pour wine": Duccio shows the jars being filled; say "servants pour into the large jars". (fix)
9. SHOULD `days[4].look`: Day 5 Van Gogh *Red Vineyard*. Kind "names" is honest: the verse names vineyards and the picture is a vineyard. The harvest-time colors are not a contradiction because no blossom is claimed. Keep it. But the workers are harvesting, not "tending", and the line drifts away from the verse. Use "the people working among them. What little fox has slipped into your vineyard, and what would it take to catch it today?" (fix)
10. NIT `days[8].alt`: only the front child folds her hands; reword. (fix)
11. Fine:
   - Day 2: Rublev *Trinity* as a stretch for "God is love" (Genesis 18), honest.
   - Day 3: West's wilderness and pillar of light (Exodus 13:21) fits Jer 2:2's "followed me in the wilderness"; the crowd is visible in the crop.
   - Day 4: Joseph embracing Benjamin (Gen 45) for forgiveness and tenderness.
   - Day 6: the Visitation for showing honor.
   - Day 8: van der Venne's Paul with Aquila and Priscilla (Acts 18:1–3), the best possible match.
   - Day 9: Chardin's grace for "give thanks", practice.
   - Darkness: Day 4 (mean 60) and Day 8 (58) are dark but readable, inside the site's range (min 18, median 97).
   - Day 7 null is accepted: the Giordano *Dream of Solomon* in the sheet is rightly rejected (reclining semi-nude). Optional later: a modest "Solomon asks for wisdom" (1 Kings 3) as a stretch.
