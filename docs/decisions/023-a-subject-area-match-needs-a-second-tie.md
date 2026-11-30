# 023: A "same subject area" bill is shown only with a second tie to the story

**Decision:** When the model says a bill is in the same broad area as a story but is not the same policy, Sidebar shows it only if code can also tie it to the story: either the sponsor's surname is in the story's text, or the bill's title shares at least two of the story's own words. Words that fill official titles ("United States Code", "amend", "granting rule-making authority") do not count.

**Why this came up:** Decision 022 removed an old filter so that more real bills could reach the model, and set a bar: on real stories, no unrelated bill may be shown. On 2026-11-30 we ran eleven real stories with no bill number, on the device and in the cloud. The search found far more of the right bills: Tarik's data-center story, which had found nothing, now showed the two Wisconsin data-center bills. But nine clearly unrelated bills were also shown across the two runs. Two patterns explained almost all of them. The state budget bill is so large that every search phrase finds it, and the model then calls it "same broad area". And one shared word is not a connection: a story about a utility rate increase was shown a bill about interest rates on late taxes. What was at stake: showing an unrelated bill as related is the one failure this feature promises to avoid.

**Options**
- **Require a second tie for the weak verdict (chosen).** Cost: some fair matches are dropped too, and a few stories now show nothing where they showed something loose.
- **Show only "same policy" matches.** Cost: Tarik's data-center story would show nothing again, because the model called its bills "same subject area".
- **Leave it, and rely on the label "Same subject area" and the line "Check the official text".** Cost: readers would sometimes be offered the state budget bill as related to a story.
- **Block the budget bill by name.** Cost: it fixes one bill in one state and one session, and leaves the one-word matches.

**What we chose and why:** Tarik chose the first option after seeing the measurement. Claude proposed the exact rule and tested it against the recorded results before any code changed: it removes eight of the nine unrelated bills and keeps every data-center pick. The model's strong verdict, "same policy", is trusted as before, and a bill from a lawmaker the story names is still shown. A review of the rule then caught that "the story names the sponsor" was being taken from the model's own list of lawmakers, so code now checks that the surname is really in the story before it counts, or before the card says "who is named in this story".

**What we gave up:** Recall, again. In the recorded runs the rule also drops a few bills a person would accept, such as a health-care-costs bill for a story about drug plan premiums. It does nothing about the model calling an unrelated bill "same policy", which happened once in the recorded runs. And "two shared words" is a blunt test: two generic words like "health" and "insurance" still pass.

**How we'll know if this was right:** The same eleven stories are run again, on the device and in the cloud, with the rule in place. The state budget bill and the one-word matches no longer appear, the data-center story still shows its bills, and every bill shown is read against its official title. Whatever unrelated bill remains is written down, with the verdict the model gave it.

**What actually happened:**
