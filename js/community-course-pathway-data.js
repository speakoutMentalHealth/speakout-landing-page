// Deterministic registry of separate, educator-review-pending pathway drafts.
import {data as batch0} from "./community-course-pathway-hausa-jss-1-3-data.js";
import {data as batch1} from "./community-course-pathway-hausa-primary-1-3-data.js";
import {data as batch2} from "./community-course-pathway-hausa-primary-4-6-data.js";
import {data as batch3} from "./community-course-pathway-hausa-ss-1-3-data.js";
import {data as batch4} from "./community-course-pathway-igbo-jss-1-3-data.js";
import {data as batch5} from "./community-course-pathway-igbo-primary-1-3-data.js";
import {data as batch6} from "./community-course-pathway-igbo-primary-4-6-data.js";
import {data as batch7} from "./community-course-pathway-igbo-ss-1-3-data.js";
import {data as batch8} from "./community-course-pathway-yoruba-jss-1-3-data.js";
import {data as batch9} from "./community-course-pathway-yoruba-primary-1-3-data.js";
import {data as batch10} from "./community-course-pathway-yoruba-primary-4-6-data.js";
import {data as batch11} from "./community-course-pathway-yoruba-ss-1-3-data.js";
import {data as batch12} from "./community-course-pathway-christian-religious-studies-jss-1-3-data.js";
import {data as batch13} from "./community-course-pathway-christian-religious-studies-primary-1-3-data.js";
import {data as batch14} from "./community-course-pathway-christian-religious-studies-primary-4-6-data.js";
import {data as batch15} from "./community-course-pathway-islamic-studies-jss-1-3-data.js";
import {data as batch16} from "./community-course-pathway-islamic-studies-primary-1-3-data.js";
import {data as batch17} from "./community-course-pathway-islamic-studies-primary-4-6-data.js";
export const PATHWAY_DATA=[
{id:"hausa",label:"Hausa",subject:"One Nigerian language",concepts:[...batch0.concepts,...batch1.concepts,...batch2.concepts,...batch3.concepts],assessments:[...batch0.assessments,...batch1.assessments,...batch2.assessments,...batch3.assessments]},
{id:"igbo",label:"Igbo",subject:"One Nigerian language",concepts:[...batch4.concepts,...batch5.concepts,...batch6.concepts,...batch7.concepts],assessments:[...batch4.assessments,...batch5.assessments,...batch6.assessments,...batch7.assessments]},
{id:"yoruba",label:"Yoruba",subject:"One Nigerian language",concepts:[...batch8.concepts,...batch9.concepts,...batch10.concepts,...batch11.concepts],assessments:[...batch8.assessments,...batch9.assessments,...batch10.assessments,...batch11.assessments]},
{id:"christian-religious-studies",label:"Christian Religious Studies",subject:"Christian Religious Studies or Islamic Studies (as applicable)",concepts:[...batch12.concepts,...batch13.concepts,...batch14.concepts],assessments:[...batch12.assessments,...batch13.assessments,...batch14.assessments]},
{id:"islamic-studies",label:"Islamic Studies",subject:"Christian Religious Studies or Islamic Studies (as applicable)",concepts:[...batch15.concepts,...batch16.concepts,...batch17.concepts],assessments:[...batch15.assessments,...batch16.assessments,...batch17.assessments]}
];
