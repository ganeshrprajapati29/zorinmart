import mongoose from 'mongoose';

export const BANNER_PLACEMENTS = [
  'hero-left-top',
  'hero-left-bottom',
  'hero-center',
  'hero-right-top',
  'hero-right-bottom',
];

const bannerSchema = new mongoose.Schema(
  {
    placement: { type: String, enum: BANNER_PLACEMENTS, required: true },
    eyebrow: { type: String, maxlength: 60 },
    title: { type: String, required: true, maxlength: 140 },
    subtitle: { type: String, maxlength: 240 },
    ctaLabel: { type: String, maxlength: 40 },
    ctaHref: { type: String, maxlength: 300 },
    image: String,
    imageAlt: String,
    poster: { type: Boolean, default: false }, // the image is a finished poster: shown full size, no text on top
    theme: { type: String, enum: ['navy', 'orange', 'cream', 'blue', 'green', 'dark'], default: 'navy' },
    metrics: [{ _id: false, value: String, label: String }],
    sortOrder: { type: Number, default: 0 },
    startsAt: Date,
    endsAt: Date,
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

bannerSchema.index({ placement: 1, isActive: 1, sortOrder: 1 });

export const Banner = mongoose.model('Banner', bannerSchema);
