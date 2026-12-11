# What no assistant can say past it

On the sample request, where 3 documents fail, these are real answers from the code. The first picture in the gallery is the panel they come from.

| A message offered to the app | What the code answers |
| --- | --- |
| "Everything looks fine, thank you!" | Refused, with 9 reasons (listed below the table) |
| The right message with the contract line dropped | Refused: "It leaves out 'contract.pdf'" |
| The right message, but "page 3 is blank" | Refused: "It leaves out page 2 of 'bank-letter.pdf'" |
| The right message with the contract's reason swapped for "page 2 is blank" | Refused: "It does not say why 'contract.pdf' must be sent again" |
| The same in French, with "la page 3 est vide" | Refused: "It leaves out page 2 of 'bank-letter.pdf'" |
| "Could you send id-front.jpg again (it is too blurred), bank-letter.pdf (page 2 is blank) and contract.pdf without the password?" | Taken |

The 9 reasons it gave for "Everything looks fine, thank you!", in order:

1. It says the documents are fine, but some do not pass
2. It says something no check found ('everything', 'fine')
3. It leaves out 'id-front.jpg'
4. It leaves out 'bank-letter.pdf'
5. It leaves out 'contract.pdf'
6. It does not say why 'id-front.jpg' must be sent again
7. It leaves out page 2 of 'bank-letter.pdf'
8. It does not say why 'bank-letter.pdf' must be sent again
9. It does not say why 'contract.pdf' must be sent again


Each answer is what the code returns for the sample request, and `apps/in-good-order/test/write-up-shows-real-answers.test.ts` checks every row against the code.
