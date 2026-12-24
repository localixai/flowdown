Change the numbers, and the answer follows.

<state people={2} days={3} />
<card>
<title>A trip to Rome</title>
<slider bind="people" min=1 max=6
  label="People" />
<slider bind="days" min=1 max=10
  label="Days" />
<metric label="About, for everyone"
  value={`€${people * days * 140}`} />
<button onpress={send(`Plan ${days} days
 for ${people}`)}>Plan it</button>
</card>
