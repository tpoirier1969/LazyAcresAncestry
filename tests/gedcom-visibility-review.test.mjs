import assert from 'node:assert/strict';
import {extractGedcomAuthoringViews} from '../tools/gedcom-authoring.mjs';
import {queueHistoricalVisibilityReview} from '../tools/gedcom-visibility-review.mjs';
const views=extractGedcomAuthoringViews(`0 HEAD
0 @I1@ INDI
1 NAME Direct date
1 DEAT
2 DATE 2 JUN 1900
0 @I2@ INDI
1 NAME Supplementary date
1 CHR
2 DATE 2 JUN 1800
0 @I3@ INDI
1 NAME Spouse date
1 FAMS @F3@
0 @I4@ INDI
1 NAME Otherwise historical
1 BIRT
2 DATE 1780
1 FAMS @F3@
0 @I5@ INDI
1 NAME Unbounded date
1 BIRT
2 DATE AFT 1750
0 @I6@ INDI
1 NAME Restricted
1 RESN privacy
1 BIRT
2 DATE 1800
0 @I7@ INDI
1 NAME Conflicting dates
1 BIRT
2 DATE 1940
1 DEAT
2 DATE 1850
0 @I_LAA_PRIVATE_1@ INDI
1 NAME Protected
1 _LAA_PRIVATE Y
0 @I8@ INDI
1 NAME Unsupported dates
1 BIRT
2 DATE 1840
1 DEAT
2 DATE 1830
0 @F3@ FAM
1 HUSB @I3@
1 WIFE @I4@
1 MARR
2 DATE 1799
0 TRLR
`);
assert.deepEqual(queueHistoricalVisibilityReview(views,{cutoff:1910}),{
 directDates:['I1','I4'],supplementalDates:['I2'],datedSpouseRecord:['I3'],
 manual:['I5','I7','I8'],restricted:['I6'],protected:['I_LAA_PRIVATE_1'],
});
assert.throws(()=>queueHistoricalVisibilityReview(views,{}),/explicit/);
