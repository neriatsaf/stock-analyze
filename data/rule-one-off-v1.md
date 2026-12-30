# Large one-off items in the debt check, 29.12.2026 (1.2.0)
Approved by the user on 29.12.2026. Written and committed before any company was computed with it. Seven companies were already known to be affected (Merck, Gilead, Trimble, McCormick, Plains, Tenet, BrightSpring); nothing below was fitted to them.

Rule in one sentence: the debt check divides net debt by the profit of the common holders without large one-off items that the filing names, in both directions.
Reason: debt is repaid from profit that repeats. A write-off of bought research does not make the debt harder to carry next year, and a gain on a sale does not make it easier.

## What counts
Only items with their own tag in the filing, for the whole company:
- acquired research written off;
- impairment of goodwill and of other assets;
- gain or loss on the sale or deconsolidation of a business or of a holding;
- profit or loss of discontinued operations;
- gain or loss on the end of a contract.
What does not count, even when a company calls it one-off: restructuring, legal costs, merger costs, tax items, changes in the value of investments, insurance, sales of property (changed, see the amendment). They come back often, or their tags mix the whole cost with single cases. A jump in profit is never taken as a sign by itself.

## How much
- Not one-off when it repeats: from each item (not from discontinued operations) the median of the same item in the three full years before the last annual report is taken off. A company that writes something off every year is corrected only for the part above its usual level.
- Large: at least 10% of the reported profit or loss of the same period. Below that it cannot change the picture, and small tags are less reliable.
- Tax: profit is after tax, so an item before tax is counted after 21%, the US federal rate. Goodwill impairment is counted in full, because it usually gives no tax relief, and discontinued operations are already reported after tax. Acquired research often gives no relief either; it is still counted after 21%, on the careful side.
- Minority owners: when the common holders get less than 90% of the profit of the whole group, only their share of the item is counted.
- Nothing twice: inside one kind, the largest tag is taken and not the sum. Other impairments are counted without the goodwill part. When discontinued operations and another item point the same way, only the larger of the two is counted.
- The last four quarters: year, plus the part of this year, minus the same part of last year, as for profit. A part that is not reported is not guessed.
- No tag, or an amount larger than all the assets: the reported profit stays.

## Where
- The debt check only, by the same period as before: the last four quarters, or the annual report. The thresholds stay 2 and 4.
- The same check inside the entry rules of the leading list, for the annual report and for the four quarters. The ranking formula does not change.
- A loss because of such items is checked by the profit without them. A profit that turns into a loss without them fails as "debt without profit".
- The screen shows what was left out and how much, in one line.

## Amendment, 29.12.2026, after the first computation
The first computation changed 14 verdicts. When they were checked against the companies' own releases, one was wrong because of the rule: Phillips 66 sold 65% of its business in Germany and Austria in 2025 and reported the gain (2,989 million) under the general tag for disposal of assets, which the rule left out. Its impairments were added back and its larger gain was not, so the profit looked better than it was.
Change: gains and losses on the disposal of assets, property included, are now read too, inside the kind "sale" (the largest tag, not the sum), in both directions. A company that sells assets every year is still covered by the usual level that is taken off, and the 10% limit stays. The reason is that the tag alone does not tell a sale of a business from a sale of property, and leaving it out favours one direction. Nothing else changed.

A second one was Honeywell: its 2025 report describes a gain of about 0.8 billion from ending an agreement with Resideo (1.22 per share after tax), with no tag of its own, while the impairments of the same year are tagged. An item like that is entered by hand in scripts/oneoff.mjs after it was read in the report, in either direction. Only companies whose verdict changed were read this way, so other untagged items can still be missing.

Marathon Petroleum tagged its 2025 gain with a minus sign. When the sale tags of the same period disagree on the sign, it is not known whether it was a gain or a loss, and the amount is not counted.

## Extension to the check "the business is not eroded", 29.12.2026
Approved by the user on 29.12.2026 at 18:01, after he was told that about 21 companies would change. That estimate cleaned only the current profit. The text below was written before the full computation.
- The check compares revenue and profit with their highest year. Profit is now compared without large one-off items, by the definition above, on both sides: the current profit and every year that can be the peak. Cleaning one side only would be unfair: a company whose best year came from selling a business would look eroded for ever.
- For an earlier year the usual level is the median of the three full years before that same year. The 10% limit, the tax and the share of minority owners are the same.
- The peak is chosen again after the cleaning, among the same years as before. Revenue does not change. The threshold (5% below the peak) does not change.
- A peak or a profit typed by hand, or one that is not the figure in the filings, is used as it is.
- The screen says what was left out, from the current profit and from the peak year.
- The leading list has no such check among its entry rules or in its formula, so nothing changes there and its record goes on.

Correction after the first computation of this check: Rockwell's 2023 peak was raised by a whole goodwill impairment in a company it holds together with a partner, although the partner bore part of it. When minority owners lost money in the period, their loss is now taken off the one-off cost, for both checks. It can take off too much when they lost for another reason, and then the correction is smaller, not larger.

## Corrections after an outside check, 30.12.2026
An outside check of this version found errors in how the rule was carried out. The definition, the 10% limit and the thresholds did not change. Written before the verdicts were computed again.
- Sale tags with opposite signs: a small opposite amount is a separate small event and not a doubt about the sign. The kind is left out only when the opposite amount is at least a tenth of the larger one. Honeywell's gain of 6,629 million on Quantinuum had been dropped because of a loss of 140 million in another tag. Marathon (173 against 897) is still left out.
- The last four quarters take the same part of last year off the full year, so both must follow the same classification: the part as it was reported up to the annual report, or, when revenue shows that the annual report already follows the new one (DuPont, Occidental), the part as reported later. For discontinued operations that were moved only after the annual report, a part that cannot be inside the year is not used, and the quarter before the start of the year is left out (Honeywell: 3,238 for nine months against 268 for the whole year, which had looked like a loss of 1,928).
- The same sale amount tagged for two years in a row belongs to the deal and not to the year, and is not counted (Fidelity National: 1,900 in 2023 and 2024).
- Cummins: the 2024 split-off of Atmus was free of tax (annual report 2025, note 29), so the whole gain is taken off and not 79% of it.
