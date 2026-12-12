<template>
  <svg class="campus" viewBox="0 0 700 270" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="mist"><stop stop-color="white" stop-opacity="0"/><stop offset=".36" stop-color="white"/></linearGradient>
      <mask id="fade"><rect width="700" height="270" fill="url(#mist)"/></mask>
      <g id="pine">
        <path d="M0 0Q-1-20 2-38M0-20L-8-30M0-15L9-23" fill="none" stroke="currentColor" stroke-width="2"/>
        <path fill="currentColor" d="M-17-28q-2-6 7-7-2-5 6-6 6-14 12-1 11 3 6 10l-12 2q17-3 14 6 7 7-14 4l-6 2q-19 2-13-5l11-3Z"/>
      </g>
      <g id="tower">
        <path fill="#ae5b4b" d="M-25 0L-12-151H12L25 0Z"/>
        <path fill="#f3bc88" d="M-12 0L-6-151H4L8 0Z"/>
        <g v-for="i in 13" :key="i" :transform="'translate(0 '+(-i*11.5)+') scale('+(1.05-i*.038)+' 1)'">
          <path fill="#723541" d="M-39-4Q-31 0-13-8H14Q31 0 39-4L28 2H-28ZM-5 11V7Q-2 2 1 7V11ZM13 11V6H16V11Z"/>
          <path fill="none" stroke="#f6cb9e" d="M-28 2H28"/>
        </g>
        <path fill="#723541" d="M-21-153L-4-163L0-184L4-163L21-153Z"/>
        <circle cy="-170" r="4" fill="#723541"/>
      </g>
    </defs>
    <g mask="url(#fade)">
      <circle cx="381" cy="107" r="68" fill="#efaa7c"/>
      <path fill="#efd0b4" d="M0 144Q53 148 121 117T206 111L259 96Q300 78 371 137L443 144Q509 112 534 117T634 76L700 50V230H0Z"/>
      <path fill="#daaa91" d="M0 132Q109 106 209 158T421 138Q503 154 589 114T700 111V224H0Z"/>
      <path fill="#c18171" d="M0 163Q80 125 147 151T332 180T525 157T700 138V211H0Z"/>
      <path fill="none" stroke="#91483f" stroke-width="1.8" d="M254 65q9-1 12 5 1-6 10-8m5-12q6-1 9 4 3-6 8-6m-70 37q5 0 8 3 2-5 7-5"/>
      <use href="#tower" x="505" y="209"/>
      <g color="#994e4c">
        <use v-for="i in 34" :key="i" href="#pine" :transform="'translate('+i*21+' 210) scale('+(0.42+0.42*Math.sin(i*15)**2)+')'"/>
      </g>
      <path fill="#f6dbc0" d="M0 206H700V270H0Z"/>
      <use href="#tower" transform="translate(505 207) scale(1 -.62)" opacity=".23"/>
      <path fill="#783747" d="M700 166Q620 188 572 194T394 207L520 210L411 214L607 217L541 223L700 230ZM0 179L334 207L183 210L280 218H0Z"/>
      <g color="#783747">
        <use v-for="i in 9" :key="i" href="#pine" :transform="'translate('+(548+i*20)+' '+(209-i*2)+') scale('+(i*.18+Math.sin(i*4)**2)+')'"/>
      </g>
      <path stroke="#fff4df" stroke-width="2" fill="none" d="M305 211h77m-48 6h69m-119 9h85m-46 6h130m-127 8h42m86-18h68m-19 8h42m-72 7h52m45 5h70m-192 9h68m-206 4h128"/>
      <path fill="#622f40" d="M700 223Q683 235 615 237L660 242L523 257L583 258L474 270H700Z"/>
      <g color="#622f40">
        <use href="#pine" transform="translate(687 242) scale(3.3)"/>
        <use href="#pine" transform="translate(647 242) scale(1.6)"/>
      </g>
    </g>
  </svg>
</template>
